import { describe, expect, it } from 'vitest'
import { needsTheApp, platform } from '../src/platform.js'

const nav = (ua, extra = {}) => ({ userAgent: ua, ...extra })
const mm = (standalone) => () => ({ matches: standalone })
const ANDROID = 'Mozilla/5.0 (Linux; Android 16; SM-S901W) AppleWebKit/537.36 Chrome/142 Mobile'
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 19_0 like Mac OS X) AppleWebKit/605.1.15 Safari'
const MAC = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 15_0) AppleWebKit/537.36 Chrome/142'

describe('one app per platform', () => {
  it('Android browser → get the APK', () => {
    expect(platform(nav(ANDROID), mm(false))).toBe('android-browser')
    expect(platform(nav(ANDROID), mm(true))).toBe('android-browser') // an installed web app too
    expect(needsTheApp('android-browser')).toBe(true)
  })

  it('iPhone: Safari → install guide; Home Screen app → the app', () => {
    expect(platform(nav(IPHONE), mm(false))).toBe('ios-browser')
    expect(platform(nav(IPHONE, { standalone: true }), mm(false))).toBe('ios-app')
    expect(needsTheApp('ios-browser')).toBe(true)
    expect(needsTheApp('ios-app')).toBe(false)
  })

  it('iPad pretending to be a Mac is still iOS', () => {
    expect(platform(nav(MAC, { platform: 'MacIntel', maxTouchPoints: 5 }), mm(false))).toBe(
      'ios-browser',
    )
  })

  it('computers keep the web app', () => {
    expect(platform(nav(MAC, { platform: 'MacIntel', maxTouchPoints: 0 }), mm(false))).toBe(
      'desktop',
    )
    expect(needsTheApp('desktop')).toBe(false)
  })
})
