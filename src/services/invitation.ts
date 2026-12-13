import { getSupabase } from './supabase'
import type {
  CreatedInvitation,
  InvitationListItem,
  InvitationPreview,
  InvitationState,
} from '@/types/circle'
import type { CircleInvitationRow } from '@/types/database'

/** Tokens are 32 random bytes in base64url: exactly 43 characters. */
export const TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/

/** Codes open the same invitation as the link. Crockford base32: no I, L, O or U. */
export const CODE_PATTERN = /^[0-9A-HJKMNP-TV-Z]{8}$/

/** Accepts a code however it was typed: lower case, spaces, dashes, O for 0, I or L for 1. */
export function parseCode(input: string): string | null {
  const code = input
    .toUpperCase()
    .replace(/[\s-]/g, '')
    .replace(/O/g, '0')
    .replace(/[IL]/g, '1')
  return CODE_PATTERN.test(code) ? code : null
}

export function formatCode(code: string): string {
  return `${code.slice(0, 4)}-${code.slice(4)}`
}

/**
 * The token lives in the URL fragment (#...), which browsers never send to
 * the server, so it stays out of hosting and proxy logs.
 */
export function buildInvitationUrl(token: string, origin = window.location.origin): string {
  return `${origin}/invite#${token}`
}

export function parseTokenFromHash(hash: string): string | null {
  const token = hash.replace(/^#/, '').trim()
  return TOKEN_PATTERN.test(token) ? token : parseCode(token)
}

// ---------------------------------------------------------------------------
// Pending invitation: survives the sign-up → confirm email → sign-in detour,
// which may happen in a new tab. Cleared on accept, decline or sign-out.
// ---------------------------------------------------------------------------
const PENDING_KEY = 'arx-pending-invite'
const PENDING_MAX_AGE_MS = 24 * 60 * 60 * 1000

export function savePendingInvite(token: string, now = Date.now()) {
  try {
    localStorage.setItem(PENDING_KEY, JSON.stringify({ token, savedAt: now }))
  } catch {
    // Storage can be unavailable (private mode); the hash still works in this tab.
  }
}

export function readPendingInvite(now = Date.now()): string | null {
  try {
    const raw = localStorage.getItem(PENDING_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as { token?: unknown; savedAt?: unknown }
    if (
      typeof parsed.token !== 'string' ||
      typeof parsed.savedAt !== 'number' ||
      now - parsed.savedAt > PENDING_MAX_AGE_MS ||
      !(TOKEN_PATTERN.test(parsed.token) || CODE_PATTERN.test(parsed.token))
    ) {
      localStorage.removeItem(PENDING_KEY)
      return null
    }
    return parsed.token
  } catch {
    return null
  }
}

export function clearPendingInvite() {
  try {
    localStorage.removeItem(PENDING_KEY)
  } catch {
    // ignore: nothing to clear
  }
}

// ---------------------------------------------------------------------------

export function invitationState(
  inv: Pick<CircleInvitationRow, 'status' | 'uses' | 'max_uses' | 'expires_at'>,
  now = new Date(),
): InvitationState {
  if (inv.status === 'revoked') return 'revoked'
  if (inv.status === 'exhausted' || inv.uses >= inv.max_uses) return 'used'
  if (new Date(inv.expires_at).getTime() <= now.getTime()) return 'expired'
  return 'active'
}

export async function createInvitation(
  circleId: string,
  expiresInHours: number,
  maxUses: number,
): Promise<CreatedInvitation> {
  const { data, error } = await getSupabase().rpc('create_invitation', {
    p_circle: circleId,
    p_expires_in_hours: expiresInHours,
    p_max_uses: maxUses,
  })
  if (error) throw error
  const r = data as { id: string; token: string; code?: string; expires_at: string; max_uses: number }
  return {
    id: r.id,
    token: r.token,
    code: r.code ?? null,
    url: buildInvitationUrl(r.token),
    expiresAt: r.expires_at,
    maxUses: r.max_uses,
  }
}

export async function listInvitations(circleId: string): Promise<InvitationListItem[]> {
  // Explicit columns: token_hash and code_hash aren’t readable by clients at all.
  const { data, error } = await getSupabase()
    .from('circle_invitations')
    .select('id, created_by, created_at, expires_at, max_uses, uses, status')
    .eq('circle_id', circleId)
    .order('created_at', { ascending: false })
    .limit(50)
  if (error) throw error
  const now = new Date()
  return data.map((i) => ({
    id: i.id,
    createdBy: i.created_by,
    createdAt: i.created_at,
    expiresAt: i.expires_at,
    maxUses: i.max_uses,
    uses: i.uses,
    state: invitationState(i, now),
  }))
}

export async function revokeInvitation(invitationId: string): Promise<void> {
  const { error } = await getSupabase().rpc('revoke_invitation', { p_invitation: invitationId })
  if (error) throw error
}

export async function previewInvitation(token: string): Promise<InvitationPreview> {
  const { data, error } = await getSupabase().rpc('preview_invitation', { p_token: token })
  if (error) throw error
  const r = data as Record<string, unknown>
  return {
    circleId: String(r.circle_id),
    circleName: String(r.circle_name),
    inviterDisplayName: String(r.inviter_display_name ?? 'Someone'),
    inviterUsername: String(r.inviter_username ?? ''),
    memberCount: Number(r.member_count ?? 0),
    expiresAt: String(r.expires_at),
    alreadyMember: Boolean(r.already_member),
  }
}

export async function acceptInvitation(token: string): Promise<{ circleId: string; alreadyMember: boolean }> {
  const { data, error } = await getSupabase().rpc('accept_invitation', { p_token: token })
  if (error) throw error
  const r = data as { circle_id: string; already_member: boolean }
  return { circleId: r.circle_id, alreadyMember: r.already_member }
}
