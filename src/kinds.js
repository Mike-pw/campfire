// V1 post kinds (CAMPFIRE_V1.md section 5.4): what each new kind may contain, and how a
// conversation is shown once replies, edits, unsends and reactions are applied.
// PURE functions only (no DOM, no Trystero), so every rule is unit-tested.
//
// Envelope checks (id, kind, ts, size) happen in feed.js / forum.js. Here, a post that doesn't
// fit its kind's rules is simply ignored: never shown, never applied (rule C1).
import { MAX_TEXT } from './config.js'
import { randomBase64url } from './crypto.js'

export const REF_RE = /^[0-9A-Za-z]{22}:[A-Za-z0-9_-]{12}$/ // "<authorUserId>:<postId>"
export const SHOWN_KINDS = ['text', 'reply'] // kinds that appear as messages in a 1:1 chat
// One-per-person kinds: each author keeps only their newest (by ts) in a conversation.
export const SINGLE_KINDS = ['got', 'reacts', 'profile']
export const REACTIONS = ['❤️', '😂', '👍', '😮', '😢', '🔥'] // offered in the app; any emoji is accepted
export const MAX_REACTS = 40
export const MAX_EMOJI_UNITS = 16 // UTF-16 code units: room for flags, skin tones, ZWJ families
export const PALETTE_SIZE = 12

const chars = (s) => [...s].length
const isObj = (v) =>
  v !== null &&
  typeof v === 'object' &&
  !Array.isArray(v) &&
  [Object.prototype, null].includes(Object.getPrototypeOf(v))
const onlyKeys = (obj, required, optional = []) =>
  isObj(obj) &&
  required.every((k) => Object.hasOwn(obj, k)) &&
  Object.keys(obj).every((k) => required.includes(k) || optional.includes(k))
const textOk = (s, max) =>
  typeof s === 'string' && s.trim() === s && chars(s) >= 1 && chars(s) <= max
const emojiOk = (s) =>
  typeof s === 'string' && s.length >= 1 && s.length <= MAX_EMOJI_UNITS && !/\s/.test(s)

export const refAuthor = (ref) => ref.slice(0, 22)
export const refOf = (post) => `${post.userId}:${post.id}`

// ---- Body rules per kind ---------------------------------------------------------------------

const RULES = {
  text: (b) => textOk(b, MAX_TEXT),
  reply: (b) =>
    onlyKeys(b, ['re', 'text'], ['on']) &&
    REF_RE.test(b.re) &&
    textOk(b.text, MAX_TEXT) &&
    (b.on === undefined || REF_RE.test(b.on)),
  edit: (b) => onlyKeys(b, ['re', 'body']) && REF_RE.test(b.re),
  unsend: (b) => onlyKeys(b, ['re']) && REF_RE.test(b.re),
  reacts: (b) =>
    onlyKeys(b, ['on']) &&
    isObj(b.on) &&
    Object.keys(b.on).length <= MAX_REACTS &&
    Object.entries(b.on).every(([ref, emoji]) => REF_RE.test(ref) && emojiOk(emoji)),
  // emoji '' = "show my initial again".
  profile: (b) =>
    onlyKeys(b, ['emoji', 'color']) &&
    (b.emoji === '' || emojiOk(b.emoji)) &&
    Number.isInteger(b.color) &&
    b.color >= 0 &&
    b.color < PALETTE_SIZE,
}

export const validBody = (kind, body) => Boolean(RULES[kind]?.(body))

// ---- Building our own posts ------------------------------------------------------------------

const post = (kind, body, now) => ({ id: randomBase64url(9), kind, ts: now, body })

export function makeReply(re, text, now) {
  const body = { re, text: typeof text === 'string' ? text.trim() : '' }
  if (!body.text) throw new Error('Empty message')
  if (chars(body.text) > MAX_TEXT) throw new Error('Message too long')
  return post('reply', body, now)
}

// An edit carries the whole new body of the original post's kind.
export function makeEdit(original, text, now) {
  const clean = typeof text === 'string' ? text.trim() : ''
  if (!clean) throw new Error('Empty message')
  if (chars(clean) > MAX_TEXT) throw new Error('Message too long')
  const body = original.kind === 'reply' ? { ...original.body, text: clean } : clean
  return post('edit', { re: refOf(original), body }, now)
}

export const makeUnsend = (target, now) => post('unsend', { re: refOf(target) }, now)

// Our reactions after setting (or, with emoji '', clearing) one. Oldest dropped past the cap.
export function makeReacts(current, ref, emoji, now) {
  const on = { ...(current ?? {}) }
  delete on[ref]
  if (emoji) on[ref] = emoji
  const keys = Object.keys(on)
  for (const k of keys.slice(0, Math.max(0, keys.length - MAX_REACTS))) delete on[k]
  return post('reacts', { on }, now)
}

export const makeProfile = (emoji, color, now) => post('profile', { emoji, color }, now)

// ---- Reading a conversation ------------------------------------------------------------------

// Newest valid post of a one-per-person kind, per author: Map userId -> post.
export function latestPerAuthor(posts, kind) {
  const best = new Map()
  for (const p of posts) {
    if (p.kind !== kind || !validBody(kind, p.body)) continue
    const prev = best.get(p.userId)
    if (!prev || p.ts > prev.ts || (p.ts === prev.ts && p.id > prev.id)) best.set(p.userId, p)
  }
  return best
}

// Refs their own authors have unsent.
export function unsentRefs(posts) {
  const gone = new Set()
  for (const p of posts) {
    if (p.kind === 'unsend' && validBody('unsend', p.body) && refAuthor(p.body.re) === p.userId) {
      gone.add(p.body.re)
    }
  }
  return gone
}

// The newest valid edit per ref, by the ref's author, whose body fits the original's kind.
function editsFor(posts, byRef) {
  const edits = new Map()
  for (const p of posts) {
    if (p.kind !== 'edit' || !validBody('edit', p.body)) continue
    const { re, body } = p.body
    const original = byRef.get(re)
    if (!original || refAuthor(re) !== p.userId || !validBody(original.kind, body)) continue
    if (original.kind === 'reply' && (body.re !== original.body.re || body.on !== original.body.on))
      continue
    const prev = edits.get(re)
    if (!prev || p.ts > prev.ts) edits.set(re, { body, ts: p.ts })
  }
  return edits
}

const textOf = (kind, body) => (kind === 'text' ? body : body.text)

// Everything a 1:1 chat shows, oldest first:
// [{ key, userId, id, kind, ts, text, edited, quote, reactions: [{ emoji, count, mine }] }]
// quote: { userId, text } | { gone: true } (unsent or no longer kept).
export function conversation(posts, { me, now, keepMs }) {
  const all = posts.filter((p) => p.ts >= now - keepMs)
  const gone = unsentRefs(all)
  const byRef = new Map()
  for (const p of all) {
    if (SHOWN_KINDS.includes(p.kind) && validBody(p.kind, p.body)) byRef.set(refOf(p), p)
  }
  const edits = editsFor(all, byRef)
  const reactions = new Map() // ref -> Map emoji -> Set userId
  for (const [userId, r] of latestPerAuthor(all, 'reacts')) {
    for (const [ref, emoji] of Object.entries(r.body.on)) {
      if (!reactions.has(ref)) reactions.set(ref, new Map())
      const byEmoji = reactions.get(ref)
      if (!byEmoji.has(emoji)) byEmoji.set(emoji, new Set())
      byEmoji.get(emoji).add(userId)
    }
  }
  const shown = (ref) => byRef.has(ref) && !gone.has(ref)
  const currentText = (ref) => {
    const p = byRef.get(ref)
    return textOf(p.kind, edits.get(ref)?.body ?? p.body)
  }
  return [...byRef.entries()]
    .filter(([ref]) => !gone.has(ref))
    .map(([ref, p]) => ({
      key: ref,
      userId: p.userId,
      id: p.id,
      kind: p.kind,
      ts: p.ts,
      text: currentText(ref),
      edited: edits.has(ref),
      quote:
        p.kind === 'reply'
          ? shown(p.body.re)
            ? { userId: refAuthor(p.body.re), text: currentText(p.body.re) }
            : { gone: true }
          : null,
      reactions: [...(reactions.get(ref) ?? new Map())].map(([emoji, who]) => ({
        emoji,
        count: who.size,
        mine: who.has(me),
      })),
    }))
    .sort((a, b) => a.ts - b.ts || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
}

// Our own posts to re-publish after a restart: everything we said that's still shown or still
// matters, with only the newest of each one-per-person kind. ('got' is rebuilt separately.)
export function ownForReseed(posts, me) {
  const mine = posts.filter((p) => p.userId === me && p.kind !== 'got')
  const singles = new Map()
  const rest = []
  for (const p of mine) {
    if (!SINGLE_KINDS.includes(p.kind)) rest.push(p)
    else if (!singles.has(p.kind) || p.ts > singles.get(p.kind).ts) singles.set(p.kind, p)
  }
  const gone = unsentRefs(mine)
  return [...rest.filter((p) => !gone.has(refOf(p))), ...singles.values()].map(
    ({ id, kind, ts, body }) => ({ id, kind, ts, body }),
  )
}

// Search the messages kept on this phone (case- and accent-insensitive).
const fold = (s) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
export function matches(text, query) {
  const q = fold(query.trim())
  return q.length > 0 && fold(text).includes(q)
}
