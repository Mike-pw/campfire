// Holding a friend's move to a new phone (docs/CHANGING_KEYS.md, "Moves: hold them").
//
// "I moved" can be proven by anyone who has the friend's backup, so it isn't applied at once.
// For MOVE_HOLD_MS the chat keeps going to their old phone, which is told and can answer
// "That's not me". After that it switches by itself, unless two different new phones claimed
// the same friend: then only comparing words in person decides. Comparing words switches at once.
// PURE: unit-tested.
import { USER_ID_RE } from './pairing.js'

export const MOVE_HOLD_MS = 3 * 24 * 60 * 60 * 1000
const MAX_CLAIMS = 3

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v)

// held = { [friendId]: [{ to, at }] }
export function cleanHeld(value) {
  const out = {}
  if (!isObj(value)) return out
  for (const [id, claims] of Object.entries(value)) {
    if (!USER_ID_RE.test(id) || !Array.isArray(claims)) continue
    const ok = claims
      .filter((c) => isObj(c) && USER_ID_RE.test(c.to) && Number.isSafeInteger(c.at))
      .slice(0, MAX_CLAIMS)
    if (ok.length) out[id] = ok
  }
  return out
}

export const claimsFor = (held, friendId) => held[friendId] ?? []

// A new claim (the same one again changes nothing; the first ones are kept, a flood isn't).
// `extra`: kept with the claim (groups keep the new phone's move commitment `c`).
export function holdMove(held, friendId, to, now, extra = {}) {
  const claims = claimsFor(held, friendId)
  if (claims.some((c) => c.to === to) || claims.length >= MAX_CLAIMS) return held
  return { ...held, [friendId]: [...claims, { ...extra, to, at: now }] }
}

// A claim is settled: switched, disputed by the old phone, or decided in person.
export function dropClaim(held, friendId, to) {
  const left = claimsFor(held, friendId).filter((c) => c.to !== to)
  const next = { ...held }
  if (left.length) next[friendId] = left
  else delete next[friendId]
  return next
}

// Friend moves whose hold is over and nothing is in doubt: [[friendId, to]].
export function dueMoves(held, now) {
  return Object.entries(held)
    .filter(([, claims]) => claims.length === 1 && now - claims[0].at >= MOVE_HOLD_MS)
    .map(([id, [c]]) => [id, c.to])
}
