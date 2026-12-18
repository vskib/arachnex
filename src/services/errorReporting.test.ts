import { afterEach, describe, expect, it, vi } from 'vitest'
import { redact, reportError, scrubEvent, startErrorReporting } from './errorReporting'

describe('redact', () => {
  it('drops the query and fragment of an address, where invite tokens live', () => {
    expect(redact('failed at https://app.example/invite#s3cretToken and https://x.supabase.co/rest/v1/p?id=eq.7')).toBe(
      'failed at https://app.example/invite and https://x.supabase.co/rest/v1/p',
    )
  })

  it('removes coordinates, email addresses and ids', () => {
    expect(redact('at 13.621775,123.194824 for ana@example.com 3f2b8c1e-9a4d-4e6f-8b2a-1c5d7e9f0a3b')).toBe(
      'at [number],[number] for [email] [id]',
    )
  })

  it('removes the row values Postgres quotes back', () => {
    expect(redact('Key (username)=(ana_cruz) already exists. Failing row contains (1, Ana, home).')).toBe(
      'Key (username)=([redacted]) already exists. Failing row contains ([redacted]).',
    )
  })

  it('removes long tokens', () => {
    expect(redact('bad token eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.abcDEF123_-xyz')).toBe('bad token [token]')
  })

  it('leaves an ordinary message alone', () => {
    expect(redact("Cannot read properties of undefined (reading 'name')")).toBe(
      "Cannot read properties of undefined (reading 'name')",
    )
  })
})

describe('scrubEvent', () => {
  it('keeps what locates the bug and drops everything that could identify someone', () => {
    const event = scrubEvent({
      type: undefined,
      event_id: 'abc',
      release: 'arachnex@2.5',
      user: { id: 'u1', ip_address: '1.2.3.4' },
      extra: { location: { lat: 13.6 } },
      breadcrumbs: [{ message: 'Ana arrived at Home' }],
      request: { url: 'https://app.example/invite#tok', headers: { Referer: 'x', 'User-Agent': 'Phone/1' } },
      server_name: 'phone',
      exception: {
        values: [
          {
            type: 'TypeError',
            value: 'no fix at 13.621775',
            stacktrace: { frames: [{ filename: 'https://app.example/assets/a.js?v=1', lineno: 3, vars: { lat: 1 } }] },
          },
        ],
      },
    })

    expect(event.release).toBe('arachnex@2.5')
    expect(event.request).toEqual({ url: 'https://app.example/invite', headers: { 'User-Agent': 'Phone/1' } })
    expect(event.exception?.values?.[0]?.value).toBe('no fix at [number]')
    expect(event.exception?.values?.[0]?.stacktrace?.frames?.[0]).toEqual({
      filename: 'https://app.example/assets/a.js',
      lineno: 3,
    })
    for (const key of ['user', 'extra', 'breadcrumbs', 'server_name'] as const) expect(event[key]).toBeUndefined()
  })
})

describe('startErrorReporting', () => {
  afterEach(() => {
    vi.unstubAllEnvs()
    vi.unstubAllGlobals()
  })

  it('sends a caught error to Sentry, already scrubbed', async () => {
    const send = vi.fn(async (_url: string, _options: RequestInit) => new Response('{}'))
    vi.stubGlobal('fetch', send)
    vi.stubEnv('VITE_SENTRY_DSN', 'https://key@o1.ingest.sentry.io/2')

    startErrorReporting()
    console.log('Ana is at 13.621775')
    reportError(new Error('no fix for ana@example.com'))

    await vi.waitFor(() => expect(send).toHaveBeenCalled())
    const body = String(send.mock.calls[0]?.[1].body)
    expect(body).toContain('no fix for [email]')
    expect(body).toContain('"User-Agent"')
    expect(body).not.toMatch(/ana@example|13\.621775|ip_address/)
  })
})
