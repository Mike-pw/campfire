// Messages: PURE functions only (no Trystero, no DOM), so every rule is unit-tested.
//
// Each person owns one signed slot per channel: { v: 1, name, posts: [{ id, kind, ts, body }] }.
// Trystero signs it, so only its owner can write it. vault.js keeps an encrypted copy on device.
import {
  EXPIRY_GRACE_MS,
  MAX_FUTURE_MS,
  MAX_NAME,
  MAX_POSTS,
  MAX_SLOT_BYTES,
  MAX_TEXT,
  MAX_UNKNOWN_BODY,
  TTL_MS,
} from './config.js'
import { randomBase64url } from './crypto.js'
import { singleId } from './kinds.js'

const ID_RE = /^[A-Za-z0-9_-]{12}$/
const KIND_RE = /^[a-z0-9-]{1,16}$/
const KNOWN_KINDS = new Set(['text']) // future clients may add kinds; older ones ignore them

const encoder = new TextEncoder()
const jsonBytes = (value) => encoder.encode(JSON.stringify(value)).length
const charCount = (s) => [...s].length // code points: an emoji counts as one
const isPlainObject = (v) =>
  v !== null &&
  typeof v === 'object' &&
  !Array.isArray(v) &&
  [Object.prototype, null].includes(Object.getPrototypeOf(v))
const hasExactly = (obj, keys) => {
  const own = Object.keys(obj)
  return own.length === keys.length && keys.every((k) => Object.hasOwn(obj, k))
}

// A new text post. Throws on empty / too long (caller shows the reason).
export function makePost(text, now) {
  const body = typeof text === 'string' ? text.trim() : ''
  if (!body) throw new Error('Empty message')
  if (charCount(body) > MAX_TEXT) throw new Error('Message too long')
  return { id: randomBase64url(9), kind: 'text', ts: now, body } // 9 bytes → 12 chars
}

// Drop posts older than `keepMs` (your retention setting) and keep only the newest MAX_POSTS.
export function prune(posts, now, keepMs = TTL_MS) {
  return posts
    .filter((p) => p.ts >= now - Math.min(keepMs, TTL_MS))
    .sort((a, b) => a.ts - b.ts)
    .slice(-MAX_POSTS)
}

export function validPost(post, now) {
  if (!isPlainObject(post) || !hasExactly(post, ['id', 'kind', 'ts', 'body'])) return false
  if (typeof post.id !== 'string' || !ID_RE.test(post.id)) return false
  if (typeof post.kind !== 'string' || !KIND_RE.test(post.kind)) return false
  // Grace on expiry: own-slot pruning runs on a 60 s timer and clocks skew, so one slightly
  // stale post must never get a whole slot rejected. merge() hides anything past TTL.
  if (!Number.isSafeInteger(post.ts)) return false
  if (post.ts > now + MAX_FUTURE_MS || post.ts < now - TTL_MS - EXPIRY_GRACE_MS) return false
  if (post.kind === 'text') {
    return (
      typeof post.body === 'string' && charCount(post.body) >= 1 && charCount(post.body) <= MAX_TEXT
    )
  }
  // Unknown kind: any JSON body up to 2 KB. Accepted for forward compatibility, never rendered.
  return post.body !== undefined && jsonBytes(post.body) <= MAX_UNKNOWN_BODY
}

// The Trystero `validate` hook: the slot's *shape* only (V1 compatibility rule C1). Individual
// posts are checked by cleanSlot(), so one malformed or too-new post drops just that post,
// never everything a person has said.
export function validate(value) {
  if (!isPlainObject(value) || !hasExactly(value, ['v', 'name', 'posts'])) return false
  if (value.v !== 1) return false
  if (typeof value.name !== 'string') return false
  const nameLength = charCount(value.name.trim())
  if (nameLength < 1 || nameLength > MAX_NAME) return false
  if (!Array.isArray(value.posts) || value.posts.length > MAX_POSTS) return false
  return jsonBytes(value) <= MAX_SLOT_BYTES
}

// The slot with only its valid posts (first of any duplicate id).
export function cleanSlot(value, now) {
  const ids = new Set()
  const posts = value.posts.filter((post) => {
    if (!validPost(post, now) || ids.has(post.id)) return false
    ids.add(post.id)
    return true
  })
  return posts.length === value.posts.length ? value : { ...value, posts }
}

// ---- "Delivered" (1:1 only) ------------------------------------------------------------------
// When my phone receives a friend's messages, my slot carries one tiny 'got' post: "I have your
// posts up to ts X". It says the message reached their phone, never whether they read it.
// Older clients see an unknown kind and ignore it (forward compatibility, above).
export const GOT_KIND = 'got'

export const makeGot = (upTo, now) => ({
  id: randomBase64url(9),
  kind: GOT_KIND,
  ts: now,
  body: { upTo },
})

// The newest "got up to" in a friend's slot (0 if none or malformed).
export function gotUpTo(slot) {
  let best = 0
  for (const p of Array.isArray(slot?.posts) ? slot.posts : []) {
    const upTo = p?.kind === GOT_KIND ? p.body?.upTo : undefined
    if (Number.isSafeInteger(upTo) && upTo > best) best = upTo
  }
  return best
}

// A slot's posts with the previous post of the same one-per-person kind replaced by `post`
// ('got', 'reacts', 'profile': CAMPFIRE_V1.md 5.4 ①).
export const withSingle = (posts, post) => [
  ...posts.filter((p) => singleId(p) !== singleId(post)),
  post,
]
export const withGot = withSingle

// The slot minus 'got' posts: those are status, never stored or shown as messages.
export const withoutGot = (slot) =>
  slot && Array.isArray(slot.posts)
    ? { ...slot, posts: slot.posts.filter((p) => p?.kind !== GOT_KIND) }
    : slot

// ---- What the screen shows ----------------------------------------------------------------

// Every post seen, keyed by `${userId}:${id}`: keeps a friend's messages on screen after they
// go offline (Trystero drops a departed user's slot). Returns the posts that were new, so the
// caller can store just those. Posts at or before `cutoff` were forgotten and stay forgotten.
export function absorb(seen, userId, slot, cutoff = 0) {
  const fresh = []
  if (!slot || !Array.isArray(slot.posts)) return fresh
  for (const post of slot.posts) {
    const key = `${userId}:${post.id}`
    if (post.ts <= cutoff || seen.has(key)) continue
    const entry = { userId, ...post }
    seen.set(key, entry)
    fresh.push(entry)
  }
  return fresh
}

// Visible timeline: known kinds only, nothing older than `keepMs`, sorted by time then id.
export function timeline(seen, now, keepMs = TTL_MS) {
  return [...seen.values()]
    .filter((p) => KNOWN_KINDS.has(p.kind) && p.ts >= now - Math.min(keepMs, TTL_MS))
    .sort((a, b) => a.ts - b.ts || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
}

// Spec merge(): all current slots → one timeline (deduped by userId + id).
export function merge(allSlots, now) {
  const seen = new Map()
  for (const [userId, slot] of Object.entries(allSlots ?? {})) absorb(seen, userId, slot)
  return timeline(seen, now)
}
