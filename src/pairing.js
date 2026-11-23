// Pairing codes: create, parse, strip from the URL. Pure except takePairFragment (touches location).
import { PAIR_TTL_MS } from './config.js'
import { derive, randomBase64url } from './crypto.js'

// Trystero 0.27 userIds are 22 base62 chars (core/dist/utils.mjs userIdRegex).
export const USER_ID_RE = /^[0-9A-Za-z]{22}$/
// 32 random bytes, unpadded base64url.
export const SECRET_RE = /^[A-Za-z0-9_-]{43}$/
// pair = add a friend; join = a group ceremony. Same shape: who is showing it + a one-time secret.
// Optional living-QR frame (spec v4 D4): `.counter.tag`.
const CODE_RE =
  /^(pair|join|vault|recover)=([0-9A-Za-z]{22})\.([A-Za-z0-9_-]{43})(?:\.(\d{1,12})\.([A-Za-z0-9_-]{16}))?$/

const invalid = () => new Error('Invalid pairing code') // never includes the input

// Pending pairing on the inviter: memory only, one-time, expires after PAIR_TTL_MS.
export function createPending(now = Date.now()) {
  return { pairSecret: randomBase64url(32), createdAt: now, used: false }
}

export function isPendingUsable(pending, now = Date.now()) {
  return Boolean(pending) && !pending.used && now - pending.createdAt < PAIR_TTL_MS
}

// The secret goes in the #fragment, which browsers never send to any server.
const withFrame = (frame) => (frame ? `.${frame.c}.${frame.t}` : '')

export function pairLink(origin, userId, pairSecret, frame = null) {
  return `${origin}/#pair=${userId}.${pairSecret}${withFrame(frame)}`
}

export function joinLink(origin, userId, code, frame = null) {
  return `${origin}/#join=${userId}.${code}${withFrame(frame)}`
}

// Recovery (CAMPFIRE_V1.md 5.4): a new phone's living code. Friends scan it to hand over their
// piece; your old phone scans it to hand over everything.
export function recoverLink(origin, userId, sessionSecret, frame = null) {
  return `${origin}/#recover=${userId}.${sessionSecret}${withFrame(frame)}`
}

// Opening a vault together: the opener's living code (session secret + frame).
export function vaultLink(origin, userId, sessionSecret, frame = null) {
  return `${origin}/#vault=${userId}.${sessionSecret}${withFrame(frame)}`
}

// ---- Living QR (spec v4 D4) ----------------------------------------------------------------
// The QR on screen changes every FRAME_MS. Each frame = a counter + a tag only the code's
// holder can compute. The scanner hands the frame back in its hello; the shower accepts only
// frames from the last FRESH_MS. A forwarded screenshot goes stale before it's useful.
export const FRAME_MS = 5000
export const FRESH_MS = 30 * 1000

export const frameCounter = (now = Date.now()) => Math.floor(now / FRAME_MS)

export async function makeFrame(secret, now = Date.now()) {
  const c = frameCounter(now)
  return { c, t: (await derive('campfire/qr-frame/v1', secret, String(c))).slice(0, 16) }
}

export async function isFreshFrame(secret, frame, now = Date.now()) {
  if (!frame || !Number.isSafeInteger(frame.c) || typeof frame.t !== 'string') return false
  const current = frameCounter(now)
  if (frame.c > current + 1 || frame.c < current - FRESH_MS / FRAME_MS) return false
  const { t } = await makeFrame(secret, frame.c * FRAME_MS)
  return t === frame.t
}

// Accepts a full link, '#pair=…' or 'pair=…' (paste fallback).
export function parsePairCode(input) {
  if (typeof input !== 'string') throw invalid()
  let code = input.trim()
  const hash = code.indexOf('#')
  if (hash !== -1) code = code.slice(hash + 1)
  const match = CODE_RE.exec(code)
  if (!match) throw invalid()
  const frame = match[4] ? { c: Number(match[4]), t: match[5] } : null
  return { type: match[1], inviterId: match[2], pairSecret: match[3], frame }
}

// Reads a pairing code from the URL fragment and strips it from the address bar and history
// immediately, so it can't be shared, bookmarked or synced by accident.
export function takePairFragment(loc = location, hist = history) {
  if (!/^#(pair|join|vault|recover)=/.test(loc.hash)) return null
  const code = loc.hash
  hist.replaceState(null, '', loc.pathname)
  return code
}
