/**
 * Keepclip durable media cloud (client side).
 *
 * Architecture (Google-Drive style):
 * - IndexedDB  = fast local cache on this device
 * - Vercel Blob = permanent remote store (never expires unless user deletes)
 * - On every save we upload real bytes to Blob under users/{ownerId}/{videoId}/
 * - On login / dashboard open we pull remote index + files so any device sees the same cloud
 * - Play / Download always prefer: local IDB → permanent Blob URL → original CDN
 */

const DB_NAME = 'keepclip-cloud-v1'
const DB_VERSION = 1
const STORE = 'files'

function idb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION)
    req.onupgradeneeded = () => {
      const db = req.result
      if (!db.objectStoreNames.contains(STORE)) {
        db.createObjectStore(STORE)
      }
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
  // Local IDB
  try {
    const db = await idb()
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE, 'readwrite')
      const store = tx.objectStore(STORE)
      const req = store.openCursor()
      req.onsuccess = () => {
        const cursor = req.result
        if (!cursor) return
        const k = String(cursor.key)
        if (k.startsWith(`${ownerId}::${videoId}::`)) cursor.delete()
        cursor.continue()
      }
      tx.oncomplete = () => resolve()
      tx.onerror = () => reject(tx.error)
    })
  } catch {
    /* ignore */
  }

  // Remote Blob (best-effort)
  try {
    await fetch('/api/cloud/delete', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ownerId, videoId }),
    })
  } catch {
    /* ignore – user already removed metadata */
  }
}

async function fetchAsBlob(src: string): Promise<Blob | null> {
  if (!src || !/^https?:\/\//i.test(src)) return null
  try {
    // Prefer our proxy so TikTok CDN + CORS work
    const proxy = `/api/tiktok/download?src=${encodeURIComponent(src)}&name=media.bin`
    const res = await fetch(proxy)
    if (!res.ok) return null
    const blob = await res.blob()
    if (!blob.size) return null
    return blob
  } catch {
    return null
  }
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

/**
 * Download media from TikTok CDN (via proxy) into this device's cloud (IndexedDB)
 * AND push permanent copies to Vercel Blob so the same account works on every device.
 */
export async function archiveToUserCloud(
  ownerId: string,
  videoId: string,
  media: {
    playUrl?: string
    downloadUrl?: string
    coverUrl?: string
    images?: string[]
  },
): Promise<ArchiveResult> {
  const archivedParts: string[] = []
  let playUrl = media.playUrl
  let downloadUrl = media.downloadUrl || media.playUrl
  let coverUrl = media.coverUrl
  const images = [...(media.images || [])]

  const videoSrc = media.playUrl || media.downloadUrl
  if (videoSrc) {
    const blob = await fetchAsBlob(videoSrc)
    if (blob) {
      await putCloudFile(ownerId, videoId, 'video', blob)
      archivedParts.push('video')
      const local = URL.createObjectURL(blob)
      playUrl = local
      downloadUrl = local
    }
  }

  if (media.coverUrl) {
    const blob = await fetchAsBlob(media.coverUrl)
    if (blob) {
      await putCloudFile(ownerId, videoId, 'cover', blob)
      archivedParts.push('cover')
      coverUrl = URL.createObjectURL(blob)
    }
  }

  for (let i = 0; i < images.length; i++) {
    const blob = await fetchAsBlob(images[i])
    if (blob) {
      await putCloudFile(ownerId, videoId, `img_${i}`, blob)
      archivedParts.push(`img_${i}`)
      images[i] = URL.createObjectURL(blob)
    }
  }

  // Multi-device permanent store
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
          playUrl: media.playUrl,
          downloadUrl: media.downloadUrl,
          coverUrl: media.coverUrl,
          images: media.images,
        },
      }),
    })
    if (res.ok) {
      const json = (await res.json()) as { ok?: boolean; files?: Record<string, string> }
      if (json.ok && json.files) {
        remoteSynced = true
        remoteUrls = json.files
      }
    }
  } catch {
    remoteSynced = false
  }

  return { playUrl, downloadUrl, coverUrl, images, archivedParts, remoteSynced, remoteUrls }
}

/**
 * Resolve best playable URL in priority order:
 * 1. Local IndexedDB blob URL (fastest)
 * 2. Permanent Vercel Blob URL (works on any device)
 * 3. Original CDN / stored fallback
 */
export async function resolvePlayableUrl(
  ownerId: string,
  videoId: string,
  part: string,
  fallback?: string,
): Promise<string | undefined> {
  // 1) Local IDB
  try {
    const local = await getCloudObjectUrl(ownerId, videoId, part)
    if (local) return local
  } catch {
    /* continue */
  }

  // 2) Remote permanent Blob
  try {
    const res = await fetch(
      `/api/cloud/get?ownerId=${encodeURIComponent(ownerId)}&videoId=${encodeURIComponent(videoId)}`,
    )
    if (res.ok) {
      const json = (await res.json()) as { ok?: boolean; files?: Record<string, string> }
      if (json.ok && json.files) {
        // Match part: video.mp4, cover.jpg, img_0.webp …
        const match =
          json.files[`${part}.mp4`] ||
          json.files[`${part}.jpg`] ||
          json.files[`${part}.webp`] ||
          json.files[`${part}.png`] ||
          json.files[`${part}.bin`] ||
          Object.entries(json.files).find(([k]) => k.startsWith(`${part}.`))?.[1]
        if (match) return match
      }
    }
  } catch {
    /* continue */
  }

  // 3) Original
  return fallback
}

/**
 * Pull remote cloud index for this user and (optionally) hydrate local IDB.
 * Call on login / dashboard open so every device sees the same files.
 */
export async function loadRemoteCloudIndex(
  ownerId: string,
): Promise<Record<string, Record<string, string>>> {
  try {
    const res = await fetch(`/api/cloud/get?ownerId=${encodeURIComponent(ownerId)}`)
    if (!res.ok) return {}
    const json = (await res.json()) as {
      ok?: boolean
      files?: Record<string, string>
      index?: Record<string, Record<string, string>>
    }
    // Prefer full index if server returns it
    if (json.index && typeof json.index === 'object') return json.index
    // Fallback: group flat files by videoId
    if (json.files) {
      const grouped: Record<string, Record<string, string>> = {}
      for (const [pathname, url] of Object.entries(json.files)) {
        // users/{ownerId}/{videoId}/{part.ext}  or just {part.ext} when videoId filtered
        const parts = pathname.split('/')
        const videoId = parts.length >= 3 ? parts[parts.length - 2] : 'unknown'
        const file = parts[parts.length - 1]
        if (!grouped[videoId]) grouped[videoId] = {}
        grouped[videoId][file] = url
      }
      return grouped
    }
  } catch {
    /* ignore */
  }
  return {}
}
