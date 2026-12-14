import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest'

const getInfo = vi.fn()

vi.mock('@capacitor/core', () => ({
  Capacitor: { isNativePlatform: () => true },
}))

vi.mock('@capacitor/app', () => ({
  App: { getInfo },
}))

describe('Android app updates', () => {
  beforeEach(() => {
    localStorage.clear()
    getInfo.mockResolvedValue({ build: '1', version: '1.0', id: 'com.arachnex.app', name: 'ARACHNEX' })
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('compares semantic versions', async () => {
    const { isNewerVersion } = await import('./appUpdate')
    expect(isNewerVersion('1.1', '1.0')).toBe(true)
    expect(isNewerVersion('1.0.1', '1.0')).toBe(true)
    expect(isNewerVersion('1.0', '1.0')).toBe(false)
  })

  it('returns a newer release and respects dismissal', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        version: '1.1',
        downloadUrl: 'https://github.com/vskib/arachnex/releases/latest/download/ARACHNEX.apk',
      }),
    }))

    const { checkNativeAppUpdate, dismissAppUpdate } = await import('./appUpdate')
    expect(await checkNativeAppUpdate()).toMatchObject({ version: '1.1' })

    dismissAppUpdate('1.1')
    expect(await checkNativeAppUpdate()).toBeNull()
  })
})
