// Messages: PURE functions only (no Trystero, no DOM), so every rule is unit-tested.
//
// Each person owns one signed slot per channel: { v: 1, name, posts: [{ id, kind, ts, body }] }.
// Trystero signs it, so only its owner can write it. Messages live in memory only.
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

// Drop expired posts and keep only the newest MAX_POSTS.
export function prune(posts, now) {
  return posts
    .filter((p) => p.ts >= now - TTL_MS)
    .sort((a, b) => a.ts - b.ts)
    .slice(-MAX_POSTS)
}

function validPost(post, now) {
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

// The Trystero `validate` hook: true only if the whole slot is well-formed.
export function validate(value, now) {
  if (!isPlainObject(value) || !hasExactly(value, ['v', 'name', 'posts'])) return false
  if (value.v !== 1) return false
  if (typeof value.name !== 'string') return false
  const nameLength = charCount(value.name.trim())
  if (nameLength < 1 || nameLength > MAX_NAME) return false
  if (!Array.isArray(value.posts) || value.posts.length > MAX_POSTS) return false
  const ids = new Set()
  for (const post of value.posts) {
    if (!validPost(post, now) || ids.has(post.id)) return false
    ids.add(post.id)
  }
  return jsonBytes(value) <= MAX_SLOT_BYTES
}

// ---- What the screen shows ----------------------------------------------------------------

// Memory-only store of every post seen this session, keyed by `${userId}:${id}`. It keeps a
// friend's messages on screen after they go offline (Trystero drops a departed user's slot).
// Never persisted.
export function absorb(seen, userId, slot) {
  if (!slot || !Array.isArray(slot.posts)) return seen
  for (const post of slot.posts) seen.set(`${userId}:${post.id}`, { userId, ...post })
  return seen
}

// Visible timeline: known kinds only, nothing past TTL, sorted by time then id (stable).
export function timeline(seen, now) {
  return [...seen.values()]
    .filter((p) => KNOWN_KINDS.has(p.kind) && p.ts >= now - TTL_MS)
    .sort((a, b) => a.ts - b.ts || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
}

// Spec merge(): all current slots → one timeline (deduped by userId + id).
export function merge(allSlots, now) {
  const seen = new Map()
  for (const [userId, slot] of Object.entries(allSlots ?? {})) absorb(seen, userId, slot)
  return timeline(seen, now)
}
