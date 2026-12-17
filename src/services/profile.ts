import { getSupabase } from './supabase'
import { signOut } from './auth'
import { sweepRidePhotos } from './ride'
import type { FrameId } from '@/components/ui/avatarFrames'
import type { ProfileInput } from '@/utils/validation'

const BUCKET = 'avatars'
const AVATAR_SIZE = 320
const MAX_SOURCE_BYTES = 20 * 1024 * 1024

export async function updateProfile(userId: string, input: ProfileInput): Promise<void> {
  const { error } = await getSupabase()
    .from('profiles')
    .update({ username: input.username, display_name: input.displayName })
    .eq('id', userId)
  if (error) throw error
}

/**
 * Centre-crops to a small square JPEG. Redrawing also drops the photo's
 * metadata, which often includes the GPS position where it was taken.
 */
async function toAvatarJpeg(file: File): Promise<Blob> {
  if (file.size > MAX_SOURCE_BYTES) throw new Error('That photo is too large. Choose one under 20 MB')
  let bitmap: ImageBitmap
  try {
    bitmap = await createImageBitmap(file)
  } catch {
    throw new Error('That file can’t be read as a photo. Try a JPEG or PNG')
  }
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = AVATAR_SIZE
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('This browser can’t resize photos')
  const side = Math.min(bitmap.width, bitmap.height)
  const x = (bitmap.width - side) / 2
  const y = (bitmap.height - side) / 2
  // Transparent images would otherwise turn black in JPEG.
  ctx.fillStyle = '#1F181B'
  ctx.fillRect(0, 0, AVATAR_SIZE, AVATAR_SIZE)
  ctx.drawImage(bitmap, x, y, side, side, 0, 0, AVATAR_SIZE, AVATAR_SIZE)
  bitmap.close()
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('The photo couldn’t be processed'))), 'image/jpeg', 0.85),
  )
}

/** Deletes the user's stored photos, except `keep`. */
async function deletePhotos(userId: string, keep?: string): Promise<void> {
  const bucket = getSupabase().storage.from(BUCKET)
  const { data, error } = await bucket.list(userId)
  if (error) throw error
  const paths = data.map((f) => `${userId}/${f.name}`).filter((p) => p !== keep)
  if (paths.length === 0) return
  const { error: removeError } = await bucket.remove(paths)
  if (removeError) throw removeError
}

async function setAvatarUrl(userId: string, url: string | null): Promise<void> {
  const { error } = await getSupabase().from('profiles').update({ avatar_url: url }).eq('id', userId)
  if (error) throw error
}

export async function updateFrame(userId: string, frame: FrameId): Promise<void> {
  const { error } = await getSupabase().from('profiles').update({ avatar_frame: frame }).eq('id', userId)
  if (error) throw error
}

export async function uploadAvatar(userId: string, file: File): Promise<void> {
  const photo = await toAvatarJpeg(file)
  const bucket = getSupabase().storage.from(BUCKET)
  // A new name each time: old links stop working and caches never go stale.
  const path = `${userId}/${crypto.randomUUID()}.jpg`
  const { error } = await bucket.upload(path, photo, { contentType: 'image/jpeg', cacheControl: '31536000' })
  if (error) throw error
  await setAvatarUrl(userId, bucket.getPublicUrl(path).data.publicUrl)
  await deletePhotos(userId, path)
}

export async function removeAvatar(userId: string): Promise<void> {
  await setAvatarUrl(userId, null)
  await deletePhotos(userId)
}

/**
 * Permanent. Photos go first: they live outside the database, so they can't
 * be part of delete_account()'s transaction, and must not be left behind.
 */
export async function deleteAccount(userId: string, confirmUsername: string): Promise<void> {
  await removeAvatar(userId)
  const { error } = await getSupabase().rpc('delete_account', { p_confirm_username: confirmUsername })
  if (error) throw error
  // Ride photos can only go now that their threads have (a snapped one keeps
  // its photos). Best effort: nobody else can read them either way.
  await sweepRidePhotos(userId).catch(() => {})
  await signOut()
}
