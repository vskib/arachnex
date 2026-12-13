const BASE = (() => {
  try {
    return `${new URL(import.meta.env.VITE_SUPABASE_URL ?? '').origin}/storage/v1/object/public/avatars/`
  } catch {
    return null
  }
})()

/**
 * The photo's address if it is in this app's own storage, else null. A photo
 * loads for everyone in the circle, so one hosted elsewhere would tell its
 * host who is looking, and from where. The database checks the rest of the
 * address (migration 0012) but doesn't know its own public host.
 */
export function ownAvatarUrl(url: string | null | undefined): string | null {
  return url && BASE && url.startsWith(BASE) ? url : null
}
