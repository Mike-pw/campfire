// One Campfire app per platform (spec v4 D5, decided 2026-11-21):
//   Android  → the Android app (APK). The website on an Android phone is only the download page.
//   iPhone   → the web app added to the Home Screen. In Safari it's only the install guide
//              (Safari and the Home Screen app keep separate storage = separate identities).
//   Computer → the web app, in the browser or installed.
import { isAndroidApp } from './native.js'

export function platform(nav = globalThis.navigator, mm = globalThis.matchMedia) {
  if (isAndroidApp()) return 'android-app'
  const ua = nav?.userAgent ?? ''
  const ios =
    /iPhone|iPad|iPod/.test(ua) || (nav?.platform === 'MacIntel' && nav?.maxTouchPoints > 1)
  const standalone = mm?.('(display-mode: standalone)').matches || nav?.standalone === true
  if (ios) return standalone ? 'ios-app' : 'ios-browser'
  if (/Android/.test(ua)) return 'android-browser'
  return 'desktop'
}

// Phones in a browser get the "get the app" page instead of the app.
export const needsTheApp = (p) => p === 'android-browser' || p === 'ios-browser'
