// Pairing codes: create, parse, strip from the URL. Pure except takePairFragment (touches location).
import { PAIR_TTL_MS } from './config.js'
import { randomBase64url } from './crypto.js'

// Trystero 0.27 userIds are 22 base62 chars (core/dist/utils.mjs userIdRegex).
export const USER_ID_RE = /^[0-9A-Za-z]{22}$/
// 32 random bytes, unpadded base64url.
export const SECRET_RE = /^[A-Za-z0-9_-]{43}$/
// pair = add a friend; join = a group ceremony. Same shape: who is showing it + a one-time secret.
const CODE_RE = /^(pair|join)=([0-9A-Za-z]{22})\.([A-Za-z0-9_-]{43})$/

const invalid = () => new Error('Invalid pairing code') // never includes the input

// Pending pairing on the inviter: memory only, one-time, expires after PAIR_TTL_MS.
export function createPending(now = Date.now()) {
  return { pairSecret: randomBase64url(32), createdAt: now, used: false }
}

export function isPendingUsable(pending, now = Date.now()) {
  return Boolean(pending) && !pending.used && now - pending.createdAt < PAIR_TTL_MS
}

// The secret goes in the #fragment, which browsers never send to any server.
export function pairLink(origin, userId, pairSecret) {
  return `${origin}/#pair=${userId}.${pairSecret}`
}

export function joinLink(origin, userId, code) {
  return `${origin}/#join=${userId}.${code}`
}

// Accepts a full link, '#pair=…' or 'pair=…' (paste fallback).
export function parsePairCode(input) {
  if (typeof input !== 'string') throw invalid()
  let code = input.trim()
  const hash = code.indexOf('#')
  if (hash !== -1) code = code.slice(hash + 1)
  const match = CODE_RE.exec(code)
  if (!match) throw invalid()
  return { type: match[1], inviterId: match[2], pairSecret: match[3] }
}

// Reads a pairing code from the URL fragment and strips it from the address bar and history
// immediately, so it can't be shared, bookmarked or synced by accident.
export function takePairFragment(loc = location, hist = history) {
  if (!/^#(pair|join)=/.test(loc.hash)) return null
  const code = loc.hash
  hist.replaceState(null, '', loc.pathname)
  return code
}
