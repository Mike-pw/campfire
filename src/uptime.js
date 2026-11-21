// Uptime log (spec v4 D5 test): once a minute, note that the app is alive, whether it's in the
// foreground, how many signaling relays are open and whether anyone is reachable. Counts and
// times only: no names, ids, rooms or messages. Kept 25 h on this device (localStorage).
// Gaps between entries = the app was frozen or closed. Shown in Connection details.
import { read, write } from './store.js'

const KEY = 'campfire.uptime.v1'
const EVERY_MS = 60 * 1000
const KEEP = 25 * 60 // entries (minutes)

export function loadLog() {
  try {
    const log = JSON.parse(read(KEY) ?? '[]')
    return Array.isArray(log) ? log.filter((e) => Number.isSafeInteger(e?.t)) : []
  } catch {
    return []
  }
}

export function startUptimeLog(sample) {
  const tick = () => {
    const { relays, roomsWithSomeone } = sample()
    const entry = {
      t: Date.now(),
      fg: document.visibilityState === 'visible' ? 1 : 0,
      r: relays,
      h: roomsWithSomeone > 0 ? 1 : 0,
    }
    write(KEY, JSON.stringify([...loadLog(), entry].slice(-KEEP)))
  }
  let last = 0
  const maybeTick = () => {
    if (Date.now() - last < EVERY_MS - 5000) return
    last = Date.now()
    tick()
  }
  maybeTick()
  // The Android shell pulses the page from native code (a hidden web view stops running its
  // own timers after a few minutes). Rate-limited: at most one entry a minute.
  window.campfirePulse = maybeTick
  return setInterval(maybeTick, EVERY_MS)
}

// Summary over the last `hours`: share of minutes the app was alive (in background too), and
// share with signaling up and with someone reachable. PURE (tested).
export function summarize(log, now = Date.now(), hours = 8) {
  const from = now - hours * 60 * 60 * 1000
  const recent = log.filter((e) => e.t >= from && e.t <= now)
  if (!recent.length) return null
  const span = Math.max(1, Math.round((now - Math.max(from, recent[0].t)) / EVERY_MS))
  const alive = Math.min(recent.length, span)
  const bg = recent.filter((e) => !e.fg)
  const pct = (n, d) => (d ? Math.round((100 * n) / d) : 0)
  return {
    minutes: span,
    alive: pct(alive, span),
    background: bg.length,
    signaling: pct(recent.filter((e) => e.r > 0).length, span),
    reachable: pct(recent.filter((e) => e.h).length, span),
    since: Math.max(from, recent[0].t),
  }
}
