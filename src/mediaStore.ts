/**
 * Keepclip durable media cloud (client).
 * - IndexedDB = local cache
 * - Vercel Blob = permanent remote (never expires unless user deletes)
 * - Never persist blob: URLs as the only play source
 */

const DB_NAME = 'keepclip-cloud-v1'
const DB_VERSION = 1
const STORE = 'files'

function idb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION)
    req.onupgradeneeded = () => {
      const db = req.result
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE)
    }
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}

function key(ownerId: string, videoId: string, part: string) {
  return `${ownerId}::${videoId}::${part}`
}

export async function putCloudFile(
  ownerId: string,
  videoId: string,
  part: string,
  data: Blob,
): Promise<void> {
  const db = await idb()
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite')
    tx.objectStore(STORE).put(data, key(ownerId, videoId, part))
    tx.oncomplete = () => resolve()
    tx.onerror = () => reject(tx.error)
  })
}

export async function getCloudFile(
  ownerId: string,
  videoId: string,
  part: string,
): Promise<Blob | null> {
  const db = await idb()
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, 'readonly')
    const req = tx.objectStore(STORE).get(key(ownerId, videoId, part))
    req.onsuccess = () => resolve((req.result as Blob) || null)
    req.onerror = () => reject(req.error)
  })
}

export async function getCloudObjectUrl(
  ownerId: string,
  videoId: string,
  part: string,
): Promise<string | null> {
  const blob = await getCloudFile(ownerId, videoId, part)
  if (!blob) return null
  return URL.createObjectURL(blob)
}

export async function deleteCloudFiles(ownerId: string, videoId: string): Promise<void> {
  try {
    const db = await idb()
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE, 'readwrite')
      const store = tx.objectStore(STORE)
      const req = store.openCursor()
      req.onsuccess = () => {
        const cursor = req.result
        if (!cursor) return
        if (String(cursor.key).startsWith(`${ownerId}::${videoId}::`)) cursor.delete()
        cursor.continue()
      }
      tx.oncomplete = () => resolve()
      tx.onerror = () => reject(tx.error)
    })
  } catch {
    /* ignore */
  }
  try {
    await fetch('/api/cloud/delete', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ownerId, videoId }),
    })
  } catch {
    /* ignore */
  }
}

async function fetchAsBlob(src: string): Promise<Blob | null> {
  if (!src || !/^https?:\/\//i.test(src)) return null
  try {
    const proxy = `/api/tiktok/download?src=${encodeURIComponent(src)}&name=media.bin`
    const res = await fetch(proxy)
    if (!res.ok) return null
    const blob = await res.blob()
    return blob.size ? blob : null
  } catch {
    return null
  }
}

function isPermanentUrl(url?: string) {
  if (!url || !/^https?:\/\//i.test(url)) return false
  if (url.startsWith('blob:')) return false
  return (
    url.includes('blob.vercel-storage.com') ||
    url.includes('public.blob.vercel-storage.com') ||
    url.includes('vercel-storage.com')
  )
}

export type ArchiveResult = {
  playUrl?: string
  downloadUrl?: string
  coverUrl?: string
  images?: string[]
  archivedParts: string[]
  remoteSynced: boolean
  remoteUrls?: Record<string, string>
}

export async function archiveToUserCloud(
  ownerId: string,
  videoId: string,
  media: {
    playUrl?: string
    downloadUrl?: string
    coverUrl?: string
    images?: string[]
  },
  meta?: Record<string, unknown>,
): Promise<ArchiveResult> {
  const archivedParts: string[] = []
  // Keep original https sources for remote upload (never send blob:)
  const origPlay = media.playUrl && !media.playUrl.startsWith('blob:') ? media.playUrl : undefined
  const origDl =
    media.downloadUrl && !media.downloadUrl.startsWith('blob:') ? media.downloadUrl : origPlay
  const origCover = media.coverUrl && !media.coverUrl.startsWith('blob:') ? media.coverUrl : undefined
  const origImages = (media.images || []).filter((u) => u && !u.startsWith('blob:'))

  let playUrl = origPlay
  let downloadUrl = origDl || origPlay
  let coverUrl = origCover
  const images = [...origImages]

  // Local IDB cache
  const videoSrc = origPlay || origDl
  if (videoSrc) {
    const blob = await fetchAsBlob(videoSrc)
    if (blob) {
      await putCloudFile(ownerId, videoId, 'video', blob)
      archivedParts.push('video')
    }
  }
  if (origCover) {
    const blob = await fetchAsBlob(origCover)
    if (blob) {
      await putCloudFile(ownerId, videoId, 'cover', blob)
      archivedParts.push('cover')
    }
  }
  for (let i = 0; i < images.length; i++) {
    const blob = await fetchAsBlob(images[i])
    if (blob) {
      await putCloudFile(ownerId, videoId, `img_${i}`, blob)
      archivedParts.push(`img_${i}`)
    }
  }

  // Permanent remote Blob
  let remoteSynced = false
  let remoteUrls: Record<string, string> = {}
  try {
    const res = await fetch('/api/cloud/put', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ownerId,
        videoId,
        media: {
          playUrl: origPlay,
          downloadUrl: origDl,
          coverUrl: origCover,
          images: origImages,
        },
        meta: meta || null,
      }),
    })
    if (res.ok) {
      const json = (await res.json()) as {
        ok?: boolean
        files?: Record<string, string>
        skipped?: boolean
      }
      if (json.ok && json.files && Object.keys(json.files).length) {
        remoteSynced = true
        remoteUrls = json.files
        // Prefer permanent https URLs for vault (never blob:)
        if (json.files.video) {
          playUrl = json.files.video
          downloadUrl = json.files.video
        }
        if (json.files.cover) coverUrl = json.files.cover
        const imgKeys = Object.keys(json.files)
          .filter((k) => k.startsWith('img_'))
          .sort()
        if (imgKeys.length) {
          for (let i = 0; i < imgKeys.length; i++) {
            images[i] = json.files[imgKeys[i]]
          }
        }
      }
    }
  } catch {
    remoteSynced = false
  }

  return { playUrl, downloadUrl, coverUrl, images, archivedParts, remoteSynced, remoteUrls }
}

export async function resolvePlayableUrl(
  ownerId: string,
  videoId: string,
  part: string,
  fallback?: string,
): Promise<string | undefined> {
  // 1) Permanent URL already stored
  if (fallback && isPermanentUrl(fallback)) return fallback

  // 2) Local IDB
  try {
    const local = await getCloudObjectUrl(ownerId, videoId, part)
    if (local) return local
  } catch {
    /* continue */
  }

  // 3) Remote permanent Blob
  try {
    const res = await fetch(
      `/api/cloud/get?ownerId=${encodeURIComponent(ownerId)}&videoId=${encodeURIComponent(videoId)}`,
    )
    if (res.ok) {
      const json = (await res.json()) as { ok?: boolean; files?: Record<string, string> }
      if (json.ok && json.files) {
        const match =
          json.files[part] ||
          json.files[`${part}.mp4`] ||
          json.files[`${part}.jpg`] ||
          json.files[`${part}.webp`] ||
          json.files[`${part}.png`] ||
          json.files[`${part}.bin`] ||
          Object.entries(json.files).find(([k]) => k === part || k.startsWith(`${part}.`))?.[1]
        if (match) return match
      }
    }
  } catch {
    /* continue */
  }

  // 4) Fallback only if still http(s) and not blob:
  if (fallback && /^https?:\/\//i.test(fallback) && !fallback.startsWith('blob:')) return fallback
  return undefined
}

export type RemoteCloudItem = {
  files: Record<string, string>
  meta?: Record<string, unknown>
}

export async function loadRemoteCloudIndex(
  ownerId: string,
): Promise<Record<string, RemoteCloudItem>> {
  try {
    const res = await fetch(`/api/cloud/get?ownerId=${encodeURIComponent(ownerId)}`)
    if (!res.ok) return {}
    const json = (await res.json()) as {
      ok?: boolean
      items?: Record<string, RemoteCloudItem>
      index?: Record<string, Record<string, string>>
    }
    if (json.items && typeof json.items === 'object') return json.items
    // Legacy flat index
    if (json.index) {
      const out: Record<string, RemoteCloudItem> = {}
      for (const [vid, files] of Object.entries(json.index)) {
        out[vid] = { files }
      }
      return out
    }
  } catch {
    /* ignore */
  }
  return {}
}
