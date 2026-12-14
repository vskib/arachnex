// Sends to the Android app through Firebase Cloud Messaging (HTTP v1).
// Only web standards in here, so the unit tests can run it too.

export type Outcome = 'sent' | 'retry' | 'gone' | 'refused'

/** The parts used of the key file from Firebase (Project settings, Service accounts). */
export interface ServiceAccount {
  project_id: string
  client_email: string
  private_key: string
}

const TOKEN_URL = 'https://oauth2.googleapis.com/token'

const base64url = (data: string | ArrayBuffer): string => {
  const bytes = typeof data === 'string' ? new TextEncoder().encode(data) : new Uint8Array(data)
  let raw = ''
  for (const b of bytes) raw += String.fromCharCode(b)
  return btoa(raw).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

async function requestToken(account: ServiceAccount): Promise<string> {
  const pem = account.private_key.replace(/-----[A-Z ]+-----|\s/g, '')
  const key = await crypto.subtle.importKey(
    'pkcs8',
    Uint8Array.from(atob(pem), (c) => c.charCodeAt(0)),
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
    false,
    ['sign'],
  )
  const now = Math.floor(Date.now() / 1000)
  const claims = {
    iss: account.client_email,
    scope: 'https://www.googleapis.com/auth/firebase.messaging',
    aud: TOKEN_URL,
    iat: now,
    exp: now + 3600,
  }
  const unsigned = `${base64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }))}.${base64url(JSON.stringify(claims))}`
  const signature = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, new TextEncoder().encode(unsigned))
  const res = await fetch(TOKEN_URL, {
    method: 'POST',
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion: `${unsigned}.${base64url(signature)}`,
    }),
    signal: AbortSignal.timeout(10_000),
  })
  if (!res.ok) throw new Error(`Google refused the Firebase key: ${res.status}`)
  return ((await res.json()) as { access_token: string }).access_token
}

// Valid for an hour; shared by everything sent in the meantime.
let saved: { token: Promise<string>; until: number } | null = null

function accessToken(account: ServiceAccount): Promise<string> {
  if (!saved || Date.now() > saved.until) {
    const token = requestToken(account)
    const mine = { token, until: Date.now() + 50 * 60_000 }
    saved = mine
    token.catch(() => {
      if (saved === mine) saved = null
    })
  }
  return saved.token
}

export async function sendFcm(
  account: ServiceAccount,
  token: string,
  message: Record<string, string>,
  urgent: boolean,
): Promise<Outcome> {
  try {
    const res = await fetch(`https://fcm.googleapis.com/v1/projects/${account.project_id}/messages:send`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${await accessToken(account)}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        message: {
          token,
          notification: { title: message.title, body: message.body },
          data: { url: message.url ?? '/' },
          android: {
            // High wakes a sleeping phone.
            priority: urgent ? 'HIGH' : 'NORMAL',
            ttl: '3600s',
            notification: { channel_id: 'alerts', tag: message.tag },
          },
        },
      }),
      signal: AbortSignal.timeout(10_000),
    })
    await res.body?.cancel()
    if (res.ok) return 'sent'
    if (res.status === 404) return 'gone' // uninstalled, or signed out
    if (res.status === 401) saved = null
    if (res.status === 401 || res.status === 429 || res.status >= 500) return 'retry'
    console.error(`Firebase refused: ${res.status}`)
    return 'refused'
  } catch (err) {
    console.error('Firebase not reached:', err instanceof Error ? err.message : 'unknown error')
    return 'retry'
  }
}
