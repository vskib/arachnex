import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

// The Edge Function's sender, with a real key and a pretend Google.
const message = { title: 'SOS from Ana', body: 'Family', tag: 'sos-1', key: 'sos', url: '/sos' }
const fetchMock = vi.fn()
let keys: CryptoKeyPair
let account: { project_id: string; client_email: string; private_key: string }
let status = 200

const decode = (part: string) => JSON.parse(atob(part.replace(/-/g, '+').replace(/_/g, '/'))) as Record<string, unknown>
const sends = () => fetchMock.mock.calls.filter(([url]) => String(url).includes('messages:send'))
const logins = () => fetchMock.mock.calls.filter(([url]) => String(url).includes('oauth2'))

async function load() {
  vi.resetModules()
  return import('../../supabase/functions/push/fcm.ts')
}

beforeEach(async () => {
  keys = await crypto.subtle.generateKey(
    { name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' },
    true,
    ['sign', 'verify'],
  )
  const der = new Uint8Array(await crypto.subtle.exportKey('pkcs8', keys.privateKey))
  const body = btoa(String.fromCharCode(...der)).replace(/.{64}/g, '$&\n')
  account = {
    project_id: 'arx',
    client_email: 'push@arx.example',
    private_key: `-----BEGIN PRIVATE KEY-----\n${body}\n-----END PRIVATE KEY-----\n`,
  }
  status = 200
  fetchMock.mockReset().mockImplementation(async (url: string) =>
    url.includes('oauth2') ? Response.json({ access_token: 'pass' }) : new Response('{}', { status }),
  )
  vi.stubGlobal('fetch', fetchMock)
  vi.spyOn(console, 'error').mockImplementation(() => {})
})
afterEach(() => vi.unstubAllGlobals())

describe('sending to the Android app', () => {
  it('signs in with a valid signature and sends an urgent alert', async () => {
    const { sendFcm } = await load()
    await expect(sendFcm(account, 'phone', message, true)).resolves.toBe('sent')

    const assertion = ((logins()[0]![1] as RequestInit).body as URLSearchParams).get('assertion')!
    const [head, claims, signature] = assertion.split('.') as [string, string, string]
    expect(decode(claims)).toMatchObject({ iss: 'push@arx.example', aud: 'https://oauth2.googleapis.com/token' })
    const bytes = Uint8Array.from(atob(signature.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0))
    const signed = new TextEncoder().encode(`${head}.${claims}`)
    await expect(crypto.subtle.verify('RSASSA-PKCS1-v1_5', keys.publicKey, bytes, signed)).resolves.toBe(true)

    const [url, init] = sends()[0] as [string, RequestInit]
    expect(url).toBe('https://fcm.googleapis.com/v1/projects/arx/messages:send')
    expect(init.headers).toMatchObject({ Authorization: 'Bearer pass' })
    expect(JSON.parse(init.body as string)).toMatchObject({
      message: {
        token: 'phone',
        notification: { title: 'SOS from Ana', body: 'Family' },
        data: { url: '/sos' },
        android: { priority: 'HIGH', notification: { channel_id: 'alerts', tag: 'sos-1' } },
      },
    })
  })

  it('signs in once for several phones', async () => {
    const { sendFcm } = await load()
    await Promise.all(['a', 'b', 'c'].map((t) => sendFcm(account, t, message, true)))
    expect(sends()).toHaveLength(3)
    expect(logins()).toHaveLength(1)
  })

  it.each([
    [404, 'gone'],
    [401, 'retry'],
    [429, 'retry'],
    [503, 'retry'],
    [403, 'refused'],
  ])('Firebase answering %i means %s', async (code, outcome) => {
    status = code
    await expect((await load()).sendFcm(account, 'phone', message, true)).resolves.toBe(outcome)
  })

  it('tries again after a failed sign-in', async () => {
    const { sendFcm } = await load()
    fetchMock.mockRejectedValueOnce(new Error('offline'))
    await expect(sendFcm(account, 'phone', message, true)).resolves.toBe('retry')
    await expect(sendFcm(account, 'phone', message, true)).resolves.toBe('sent')
  })
})
