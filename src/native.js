// The Android app's native helpers (spec v4 D5), when running inside it. In browsers and the
// PWA these are no-ops. Only Campfire's own pairing links are ever handed over.
const plugin = () =>
  globalThis.Capacitor?.isNativePlatform?.()
    ? (globalThis.Capacitor.Plugins?.Campfire ?? null)
    : null

export const isAndroidApp = () => plugin() !== null

// { available, enabled } — is tap-to-pair possible on this phone right now?
export async function nfcStatus() {
  try {
    return (await plugin()?.nfcStatus()) ?? { available: false, enabled: false }
  } catch {
    return { available: false, enabled: false }
  }
}

// Offer this link over NFC (the phone acts as a tag) until cleared.
export function offerOverNfc(url) {
  plugin()
    ?.setNfcLink({ url })
    .catch(() => {})
}

export function stopOfferingOverNfc() {
  plugin()
    ?.clearNfcLink()
    .catch(() => {})
}

// ---- Message notifications (Android app; created on the phone, no push server) ----------

// Is anyone looking at Campfire right now? (Set by the Android app when it leaves the screen.)
export const inBackground = () => globalThis.campfireBackground === true

export function notifyNative(conversation, title, text) {
  plugin()
    ?.notify({ conversation, title, text })
    .catch(() => {})
}

export function clearNotifications(conversation) {
  plugin()
    ?.clearNotifications({ conversation })
    .catch(() => {})
}

// ---- Updates (Android app) -----------------------------------------------------------------

// Installed app version code; 0.3.0 has no appVersion method, so a missing one means 3.
export async function appVersionCode() {
  const p = plugin()
  if (!p) return null
  try {
    const { code } = await p.appVersion()
    return Number(code) || 0
  } catch {
    return 3
  }
}

// Hand the APK download to the phone's browser. 0.3.0 has no openUpdate, and it opens links to
// Campfire's own address inside itself (where downloads don't work) — but the same address
// with a trailing dot counts as "elsewhere", so the browser gets it.
export function openUpdate() {
  const p = plugin()
  if (!p) return
  Promise.resolve()
    .then(() => p.openUpdate())
    .catch(() => {
      globalThis.location.href = 'https://campfire.mknoel88.workers.dev./campfire.apk'
    })
}
