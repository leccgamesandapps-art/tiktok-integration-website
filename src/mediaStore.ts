/**
 * Keepclip durable media cloud (client side).
 * - IndexedDB holds real video/image bytes so playback survives expired TikTok CDN links.
 * - Optional remote sync via /api/cloud/* (Vercel Blob) so the same account shares files across devices.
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
}

/**
 * Download media from TikTok CDN (via proxy) into this device's cloud (IndexedDB).
 * Optionally push to server cloud for multi-device when /api/cloud/put is configured.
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

  // Best-effort multi-device sync (no-op if Blob token missing on server)
  let remoteSynced = false
  try {
    remoteSynced = await syncRemote(ownerId, videoId, {
      playUrl: media.playUrl,
      downloadUrl: media.downloadUrl,
      coverUrl: media.coverUrl,
      images: media.images,
    })
  } catch {
    remoteSynced = false
  }

  return { playUrl, downloadUrl, coverUrl, images, archivedParts, remoteSynced }
}

async function syncRemote(
  ownerId: string,
  videoId: string,
  media: {
    playUrl?: string
    downloadUrl?: string
    coverUrl?: string
    images?: string[]
  },
): Promise<boolean> {
  const res = await fetch('/api/cloud/put', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ownerId, videoId, media }),
  })
  if (!res.ok) return false
  const json = (await res.json()) as { ok?: boolean }
  return !!json.ok
}

/** Resolve best playable URL: local cloud → remote permanent → original CDN */
export async function resolvePlayableUrl(
  ownerId: string,
  videoId: string,
  part: string,
  fallback?: string,
): Promise<string | undefined> {
  const local = await getCloudObjectUrl(ownerId, videoId, part)
  if (local) return local
  if (fallback) return fallback
  return undefined
}
