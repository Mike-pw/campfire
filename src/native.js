// The Android app's native helpers (spec v4 D5), when running inside it. In browsers and the
// PWA these are no-ops. Only Campfire's own pairing links are ever handed over.
const plugin = () =>
  globalThis.Capacitor?.isNativePlatform?.()
    ? (globalThis.Capacitor.Plugins?.Campfire ?? null)
    : null

// Hold the flame: the background copy the Android app's service runs after Campfire is swiped
// away (the screen is gone). It relays like the app; it has no native helpers.
export const isFlame = () => Boolean(globalThis.CampfireFlame)
export const isAndroidApp = () => plugin() !== null || isFlame()

// Is "Hold the flame" on? null = not available here (not the Android app, or older than 0.7.0).
export async function holdFlame() {
  const p = plugin()
  if (!p || typeof p.holdFlame !== 'function') return null
  try {
    return Boolean((await p.holdFlame()).on)
  } catch {
    return null
  }
}

// Ask the phone's own screen lock "is this really you?" before something only the owner should
// do (handing over this Campfire or a friend's recovery piece). Elsewhere there's nothing to ask
// (browsers can't), so it's allowed.
export async function confirmOwner(reason) {
  const p = plugin()
  if (!p || typeof p.confirmOwner !== 'function') return true
  try {
    return Boolean((await p.confirmOwner({ reason })).ok)
  } catch {
    return false
  }
}

export async function setHoldFlame(on) {
  await plugin()?.setHoldFlame({ on: Boolean(on) })
}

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

// ---- Notifications: none (V1 D2) ------------------------------------------------------------

// V1 decision D2: Campfire never notifies. Only clearing notifications left by app 0.4.0 remains.
export function clearNotifications(conversation) {
  plugin()
    ?.clearNotifications({ conversation })
    .catch(() => {})
}

// ---- Updates (Android app) -----------------------------------------------------------------

// TURN relay credentials fetched by the app itself (bundled apps serve their own files under
// Campfire's address, so a plain fetch('/api/turn') would never reach the website).
// null = not the Android app, or an app older than 0.5.0 (use fetch then).
export async function nativeTurn() {
  const p = plugin()
  if (!p || typeof p.turn !== 'function') return null
  const { iceServers } = await p.turn()
  return Array.isArray(iceServers) ? iceServers : []
}

// Newest Android app's version code, as published by the website; null if unknown.
export async function latestAppCode() {
  const p = plugin()
  if (!p || typeof p.latestApp !== 'function') return null
  try {
    const { code } = await p.latestApp()
    return Number.isSafeInteger(code) ? code : null
  } catch {
    return null
  }
}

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

// Give Campfire to a friend: the share sheet with a copy of this app (Quick Share, Bluetooth…).
// null = not possible here (browsers, apps older than this); true = the sheet opened.
export const canShareApp = () => typeof plugin()?.shareApp === 'function'
export async function shareApp() {
  const p = plugin()
  if (!p || typeof p.shareApp !== 'function') return null
  try {
    await p.shareApp()
    return true
  } catch {
    return false
  }
}

// ---- Plans ------------------------------------------------------------------------------------

// "Add to calendar" in the Android app (0.6.0+): the phone's calendar app opens, pre-filled.
// Returns false when not available (browsers, older apps): the caller offers a .ics file.
export async function addToCalendarNative({
  title,
  begin,
  end,
  allDay,
  location,
  description,
  rrule = '',
}) {
  const p = plugin()
  if (!p || typeof p.addToCalendar !== 'function') return false
  try {
    await p.addToCalendar({ title, begin, end, allDay, location, description, rrule })
    return true
  } catch {
    return false
  }
}
