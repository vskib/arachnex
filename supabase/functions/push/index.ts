// Sends waiting notifications. Woken by the database (migration 0014) when
// something happens, and every minute if anything is left over.
//
// Deploy with --no-verify-jwt: the database calls it with its own password
// (PUSH_SECRET), not with a user's token. The call itself says nothing; what
// to send, and to whom, is read from the database.
import webpush from 'npm:web-push@3.6.7'
import { sendFcm, type Outcome, type ServiceAccount } from './fcm.ts'

interface Device {
  id: string
  endpoint: string
  p256dh: string | null // null for the Android app
  auth: string | null
}
interface Job {
  id: string
  urgent: boolean
  message: Record<string, string>
  to: Device[]
}

const env = (name: string): string => {
  const value = Deno.env.get(name)
  if (!value) throw new Error(`${name} is not set`)
  return value
}

const PUSH_SECRET = env('PUSH_SECRET')
const SERVICE_KEY = env('SUPABASE_SERVICE_ROLE_KEY')
const REST = `${env('SUPABASE_URL')}/rest/v1/rpc/`
const vapidDetails = {
  subject: env('VAPID_SUBJECT'), // mailto: address the push services can write to
  publicKey: env('VAPID_PUBLIC_KEY'),
  privateKey: env('VAPID_PRIVATE_KEY'),
}

// Only needed for the Android app. A bad value must not stop the browsers' alerts.
let firebase: ServiceAccount | null = null
try {
  firebase = JSON.parse(Deno.env.get('FIREBASE_SERVICE_ACCOUNT') ?? 'null') as ServiceAccount | null
} catch {
  console.error('FIREBASE_SERVICE_ACCOUNT is not valid JSON: paste the whole key file')
}

async function rpc(name: string, args: object): Promise<unknown> {
  const res = await fetch(REST + name, {
    method: 'POST',
    headers: { apikey: SERVICE_KEY, Authorization: `Bearer ${SERVICE_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(args),
  })
  const text = await res.text()
  if (!res.ok) throw new Error(`${name} failed: ${res.status} ${text}`)
  return text ? JSON.parse(text) : null
}

/** Compares hashes, so the time taken says nothing about the password. */
async function isFromDatabase(given: string | null): Promise<boolean> {
  const hash = async (s: string) => new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))
  const [a, b] = await Promise.all([hash(given ?? ''), hash(PUSH_SECRET)])
  return a.reduce((diff, byte, i) => diff | (byte ^ b[i]!), 0) === 0
}

async function send(job: Job, device: Device): Promise<Outcome> {
  if (device.endpoint.startsWith('fcm:')) {
    if (firebase) return sendFcm(firebase, device.endpoint.slice(4), job.message, job.urgent)
    console.error('FIREBASE_SERVICE_ACCOUNT is not set up: the Android app gets no alerts')
    return 'refused'
  }
  let request
  try {
    request = webpush.generateRequestDetails(
      { endpoint: device.endpoint, keys: { p256dh: device.p256dh ?? '', auth: device.auth ?? '' } },
      JSON.stringify(job.message),
      // Old news helps nobody: give up on a phone that stays off for an hour.
      { vapidDetails, TTL: 3600, urgency: job.urgent ? 'high' : 'normal' },
    )
  } catch {
    return 'gone' // keys that can't be encrypted to will never work
  }
  try {
    const res = await fetch(request.endpoint, {
      method: 'POST',
      headers: request.headers as Record<string, string>,
      body: request.body as BodyInit,
      redirect: 'manual',
      signal: AbortSignal.timeout(10_000),
    })
    await res.body?.cancel()
    if (res.ok) return 'sent'
    if (res.status === 404 || res.status === 410) return 'gone'
    if (res.status === 429 || res.status >= 500) return 'retry'
    // Usually a wrong VAPID key. Never log the address: it is the device's.
    console.error(`push service refused: ${new URL(device.endpoint).hostname} ${res.status}`)
    return 'refused'
  } catch {
    return 'retry'
  }
}

async function run(job: Job): Promise<void> {
  const outcomes = await Promise.all(job.to.map((device) => send(job, device)))
  const which = (o: Outcome) => job.to.filter((_, i) => outcomes[i] === o).map((d) => d.id)
  await rpc('finish_push', { p_job: job.id, p_retry: which('retry'), p_gone: which('gone') })
}

Deno.serve(async (req) => {
  if (req.method !== 'POST' || !(await isFromDatabase(req.headers.get('x-push-secret')))) {
    return new Response(null, { status: 401 })
  }
  try {
    const jobs = (await rpc('claim_push', {})) as Job[]
    const results = await Promise.allSettled(jobs.map(run))
    for (const r of results) if (r.status === 'rejected') console.error(r.reason)
    return Response.json({ jobs: jobs.length })
  } catch (err) {
    console.error(err)
    return new Response(null, { status: 500 })
  }
})
