import { getSupabase } from './supabase'

const BUCKET = 'ride-photos'
/** Long edge of an uploaded photo: enough to read a plate, small enough for mobile data. */
const MAX_EDGE = 1280
const MAX_SOURCE_BYTES = 25 * 1024 * 1024
const URL_SECONDS = 3600

export const MAX_RIDE_PHOTOS = 3
export const PLATE_MAX = 20

export interface Ride {
  plate: string | null
  /** Paths in the private bucket. */
  photos: string[]
}

export interface NewRide {
  plate?: string
  files: File[]
}

/** Ride details for these threads, by thread id. Threads without any are left out. */
export async function listRides(threadIds: string[]): Promise<Record<string, Ride>> {
  if (threadIds.length === 0) return {}
  const { data, error } = await getSupabase().from('thread_rides').select('thread_id, plate, photos').in('thread_id', threadIds)
  if (error) throw error
  return Object.fromEntries(data.map((r) => [r.thread_id, { plate: r.plate, photos: r.photos }]))
}

/** Short-lived links to private photos, by path. */
export async function photoUrls(paths: string[]): Promise<Record<string, string>> {
  if (paths.length === 0) return {}
  const { data, error } = await getSupabase().storage.from(BUCKET).createSignedUrls(paths, URL_SECONDS)
  if (error) throw error
  return Object.fromEntries(data.flatMap((f) => (f.path && f.signedUrl ? [[f.path, f.signedUrl]] : [])))
}

/** Scales down to a JPEG. Redrawing also drops the photo's metadata, including where it was taken. */
async function toJpeg(file: File): Promise<Blob> {
  if (file.size > MAX_SOURCE_BYTES) throw new Error('That photo is too large. Choose one under 25 MB')
  let bitmap: ImageBitmap
  try {
    bitmap = await createImageBitmap(file)
  } catch {
    throw new Error('That file can’t be read as a photo. Try a JPEG or PNG')
  }
  const scale = Math.min(1, MAX_EDGE / Math.max(bitmap.width, bitmap.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(bitmap.width * scale)
  canvas.height = Math.round(bitmap.height * scale)
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('This browser can’t resize photos')
  ctx.fillStyle = '#fff'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  bitmap.close()
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('The photo couldn’t be processed'))), 'image/jpeg', 0.8),
  )
}

/**
 * Adds a plate and/or photos to my thread. The plate goes first, since it's
 * tiny, and each photo is registered as soon as it's up, so a connection that
 * drops halfway still leaves the circle with what got through. `sent` is told
 * about each finished file, so a retry can skip it.
 */
export async function saveRide(threadId: string, ride: NewRide, sent: (file: File) => void): Promise<void> {
  const supabase = getSupabase()
  // '' clears the plate; undefined leaves it alone.
  if (ride.plate !== undefined) {
    const { error } = await supabase.rpc('set_thread_ride', { p_thread: threadId, p_plate: ride.plate })
    if (error) throw error
  }
  if (ride.files.length === 0) return

  const { data: session } = await supabase.auth.getSession()
  const uid = session.session?.user.id
  if (!uid) throw new Error('Sign in again to add photos')
  for (const file of ride.files) {
    const jpeg = await toJpeg(file)
    const path = `${uid}/${threadId}/${crypto.randomUUID()}.jpg`
    const upload = await supabase.storage.from(BUCKET).upload(path, jpeg, { contentType: 'image/jpeg' })
    if (upload.error) throw upload.error
    const current = (await listRides([threadId]))[threadId]?.photos ?? []
    const { error } = await supabase.rpc('set_thread_ride', { p_thread: threadId, p_photos: [...current, path] })
    if (error) throw error
    sent(file)
  }
}

async function removeFolder(uid: string, threadId: string): Promise<void> {
  const bucket = getSupabase().storage.from(BUCKET)
  const { data, error } = await bucket.list(`${uid}/${threadId}`)
  if (error) throw error
  if (data.length === 0) return
  const { error: removeError } = await bucket.remove(data.map((f) => `${uid}/${threadId}/${f.name}`))
  if (removeError) throw removeError
}

/** Takes the plate and photos off my thread. The server refuses once it has snapped. */
export async function clearRide(uid: string, threadId: string): Promise<void> {
  const { error } = await getSupabase().rpc('set_thread_ride', { p_thread: threadId, p_plate: '', p_photos: [] })
  if (error) throw error
  // Nobody can find them now; if this fails, the next sweep gets them.
  await removeFolder(uid, threadId).catch(() => {})
}

/**
 * Deletes my photos from threads that no longer exist. A thread can end
 * without this app open (arrival, someone closing it), so this also runs
 * whenever the app sees my threads change.
 */
export async function sweepRidePhotos(uid: string): Promise<void> {
  const supabase = getSupabase()
  const { data: folders, error } = await supabase.storage.from(BUCKET).list(uid)
  if (error) throw error
  if (folders.length === 0) return
  // Asked after listing: a folder can only be made for a thread that already exists.
  const { data: open, error: openError } = await supabase
    .from('safety_threads')
    .select('id')
    .in('id', folders.map((f) => f.name))
  if (openError) throw openError
  const keep = new Set(open.map((t) => t.id))
  for (const f of folders) if (!keep.has(f.name)) await removeFolder(uid, f.name)
}
