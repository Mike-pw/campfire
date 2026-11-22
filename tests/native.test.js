import { afterEach, describe, expect, it } from 'vitest'
import { appVersionCode, openUpdate } from '../src/native.js'

const withPlugin = (plugin) => {
  globalThis.Capacitor = { isNativePlatform: () => true, Plugins: { Campfire: plugin } }
}

afterEach(() => {
  delete globalThis.Capacitor
})

describe('appVersionCode', () => {
  it('is null outside the Android app', async () => {
    expect(await appVersionCode()).toBe(null)
  })

  it('reads the installed version', async () => {
    withPlugin({ appVersion: async () => ({ code: 4, name: '0.4.0' }) })
    expect(await appVersionCode()).toBe(4)
  })

  it('treats an app without appVersion as 0.3.0 (code 3)', async () => {
    withPlugin({})
    expect(await appVersionCode()).toBe(3)
    withPlugin({ appVersion: () => Promise.reject(new Error('not implemented')) })
    expect(await appVersionCode()).toBe(3)
  })
})

describe('openUpdate', () => {
  it('falls back to a browser-bound link on apps without openUpdate', async () => {
    const saved = globalThis.location
    globalThis.location = { href: '' }
    withPlugin({ openUpdate: () => Promise.reject(new Error('not implemented')) })
    openUpdate()
    await new Promise((r) => setTimeout(r))
    expect(globalThis.location.href).toBe('https://campfire.mknoel88.workers.dev./campfire.apk')
    globalThis.location = saved
  })
})

describe('openUpdate without the method at all', () => {
  it('still falls back', async () => {
    const saved = globalThis.location
    globalThis.location = { href: '' }
    withPlugin({})
    openUpdate()
    await new Promise((r) => setTimeout(r))
    expect(globalThis.location.href).toBe('https://campfire.mknoel88.workers.dev./campfire.apk')
    globalThis.location = saved
  })
})
