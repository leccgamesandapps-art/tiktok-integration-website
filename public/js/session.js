/** Keepclip V1 session — one account, two clouds. Vault key keepclip.v1 */
(function (global) {
  const KEY = 'keepclip.v1';
  const LEGACY = ['keepclip.cloud.v3', 'keepclip.cloud.v2'];
  const PRESERVED_IDS = [
    '1daf4af3-b4e8-45c3-8349-4b1b342908e0',
    '27e4886e-e9cf-4e7d-8640-a08b81b5be86',
  ];
  function empty() { return { version: 1, sessionUserId: null, accounts: {} }; }
  function normalizeItem(v) {
    return {
      id: v.id || v.videoId || crypto.randomUUID(),
      platform: v.platform || 'unknown',
      url: v.link || v.url || '',
      title: v.caption || v.title || '',
      author: v.username || v.authorName || v.author || '',
      mediaType: v.mediaType || (v.images && v.images.length ? 'library' : 'video'),
      thumb: v.coverUrl || v.permanentCoverUrl || v.thumb || (v.images && v.images[0]) || '',
      playUrl: v.permanentPlayUrl || v.playUrl || '',
      images: v.images || [],
      yourCode: v.yourCode || null,
      yourYtCode: v.yourYtCode || null,
      shareCode: v.shareCode || null,
      savedAt: v.savedAt || v.createdAt || new Date().toISOString(),
      cloud: v.cloud || 1,
    };
  }
  function load() {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) { const v = JSON.parse(raw); if (v && v.version === 1) return v; }
      for (const k of LEGACY) {
        const old = localStorage.getItem(k);
        if (!old) continue;
        const p = JSON.parse(old);
        const vault = empty();
        if (p.version === 3 && p.accounts) {
          for (const acc of Object.values(p.accounts)) {
            if (!acc || !acc.user) continue;
            const id = acc.user.id;
            vault.accounts[id] = {
              user: {
                id,
                email: acc.user.email || null,
                displayName: acc.user.displayName || acc.user.email || 'User',
                passwordHash: acc.user.passwordHash || null,
                createdAt: acc.user.createdAt || new Date().toISOString(),
              },
              cloud1: Array.isArray(acc.saved) ? acc.saved.map(normalizeItem) : [],
              cloud2: [],
            };
          }
          if (p.sessionUserId && p.accounts[p.sessionUserId] && p.accounts[p.sessionUserId].user) {
            vault.sessionUserId = p.accounts[p.sessionUserId].user.id;
          }
          localStorage.setItem(KEY, JSON.stringify(vault));
          return vault;
        }
      }
    } catch (e) { console.warn('session load', e); }
    return empty();
  }
  function save(vault) { localStorage.setItem(KEY, JSON.stringify(vault)); }
  function hash(pw) {
    let h = 0;
    const s = String(pw);
    for (let i = 0; i < s.length; i++) h = (Math.imul(31, h) + s.charCodeAt(i)) | 0;
    return 'kc_' + (h >>> 0).toString(16);
  }
  function uuid() {
    if (crypto.randomUUID) return crypto.randomUUID();
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function (c) {
      const r = (Math.random() * 16) | 0;
      return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16);
    });
  }
  let vault = load();
  const api = {
    PRESERVED_IDS: PRESERVED_IDS,
    getSession: function () {
      if (!vault.sessionUserId) return null;
      return vault.accounts[vault.sessionUserId] || null;
    },
    getUser: function () { return (api.getSession() || {}).user || null; },
    register: function (displayName, email, password) {
      const em = String(email).trim().toLowerCase();
      if (!em || password.length < 6) return { ok: false, error: 'Valid email and password (6+) required' };
      for (const acc of Object.values(vault.accounts)) {
        if (acc.user.email === em) return { ok: false, error: 'Email already registered on this device' };
      }
      const id = uuid();
      const user = {
        id: id,
        email: em,
        displayName: String(displayName || em.split('@')[0]).trim() || 'User',
        passwordHash: hash(password),
        createdAt: new Date().toISOString(),
      };
      vault.accounts[id] = { user: user, cloud1: [], cloud2: [] };
      vault.sessionUserId = id;
      save(vault);
      try {
        fetch('/api/cloud?action=ensure', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ userId: id, email: em, displayName: user.displayName }),
        }).catch(function () {});
      } catch (e) {}
      return { ok: true, user: user };
    },
    login: function (email, password) {
      const em = String(email).trim().toLowerCase();
      const ph = hash(password);
      for (const id of Object.keys(vault.accounts)) {
        const acc = vault.accounts[id];
        if (acc.user.email === em && acc.user.passwordHash === ph) {
          vault.sessionUserId = id;
          save(vault);
          return { ok: true, user: acc.user };
        }
      }
      return { ok: false, error: 'Wrong email or password' };
    },
    logout: function () { vault.sessionUserId = null; save(vault); },
    listCloud: function (n) {
      const s = api.getSession();
      if (!s) return [];
      return n === 2 ? s.cloud2.slice() : s.cloud1.slice();
    },
    saveItem: function (cloud, item) {
      const s = api.getSession();
      if (!s) return { ok: false, error: 'Not logged in' };
      const entry = normalizeItem(Object.assign({}, item, { cloud: cloud }));
      const key = cloud === 2 ? 'cloud2' : 'cloud1';
      const arr = s[key];
      if (arr.some(function (x) { return x.id === entry.id || (x.url && entry.url && x.url === entry.url); })) {
        return { ok: true, item: arr.find(function (x) { return x.id === entry.id || x.url === entry.url; }), existed: true };
      }
      arr.unshift(entry);
      save(vault);
      return { ok: true, item: entry };
    },
    getItem: function (cloud, id) {
      return api.listCloud(cloud).find(function (x) { return x.id === id; }) || null;
    },
    updateItem: function (cloud, id, patch) {
      const s = api.getSession();
      if (!s) return null;
      const key = cloud === 2 ? 'cloud2' : 'cloud1';
      const i = s[key].findIndex(function (x) { return x.id === id; });
      if (i < 0) return null;
      s[key][i] = Object.assign({}, s[key][i], patch);
      save(vault);
      return s[key][i];
    },
    removeItem: function (cloud, id) {
      const s = api.getSession();
      if (!s) return;
      const key = cloud === 2 ? 'cloud2' : 'cloud1';
      s[key] = s[key].filter(function (x) { return x.id !== id; });
      save(vault);
    },
  };
  global.KC = api;
})(window);
