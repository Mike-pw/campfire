// Groups, forum-style: PURE functions only (no Trystero, no DOM), so every rule is unit-tested.
//
// Each member owns one signed slot per group:
//   { v: 1, name, admitted: [userId], votes: { [topicKey]: 1 | -1 }, posts: [post] }
// - posts: `topic` { title, text } and `comment` { on: topicKey, text } (one level, no nesting)
// - votes: this person's current vote per topic. Their newest slot replaces the old one, so
//   "latest vote counts" comes for free, and a vote never takes up a post.
// - admitted: people this member let in at a ceremony. Membership = the creator, plus anyone
//   admitted by a member (see closeMembership).
// A topicKey is `${authorUserId}:${postId}`: post ids are only unique per author.
import {
  MAX_COMMENT,
  MAX_FUTURE_MS,
  MAX_MEMBERS,
  MAX_NAME,
  MAX_POSTS,
  MAX_SLOT_BYTES,
  MAX_TITLE,
  MAX_TOPIC_TEXT,
  MAX_UNKNOWN_BODY,
  MAX_VOTES,
  EXPIRY_GRACE_MS,
  GROUP_SLOT_BUDGET,
  TTL_MS,
} from './config.js'
import { randomBase64url } from './crypto.js'
import { USER_ID_RE } from './pairing.js'
import { POST_KEY_RE, SIG_RE } from './signing.js'

const ID_RE = /^[A-Za-z0-9_-]{12}$/
const KIND_RE = /^[a-z0-9-]{1,16}$/
export const TOPIC_KEY_RE = /^[0-9A-Za-z]{22}:[A-Za-z0-9_-]{12}$/

const encoder = new TextEncoder()
const jsonBytes = (value) => encoder.encode(JSON.stringify(value)).length
const chars = (s) => [...s].length
const isPlainObject = (v) =>
  v !== null &&
  typeof v === 'object' &&
  !Array.isArray(v) &&
  [Object.prototype, null].includes(Object.getPrototypeOf(v))
const hasExactly = (obj, keys) => {
  const own = Object.keys(obj)
  return own.length === keys.length && keys.every((k) => Object.hasOwn(obj, k))
}
const textOk = (s, min, max) => typeof s === 'string' && chars(s) >= min && chars(s) <= max

export const topicKey = (post) => `${post.userId}:${post.id}`

// ---- Making posts --------------------------------------------------------------------------

export function makeTopic(title, text, now) {
  const t = typeof title === 'string' ? title.trim() : ''
  const b = typeof text === 'string' ? text.trim() : ''
  if (!t) throw new Error('Title needed')
  if (chars(t) > MAX_TITLE) throw new Error('Title too long')
  if (chars(b) > MAX_TOPIC_TEXT) throw new Error('Text too long')
  return { id: randomBase64url(9), kind: 'topic', ts: now, body: { title: t, text: b } }
}

export function makeComment(on, text, now) {
  const b = typeof text === 'string' ? text.trim() : ''
  if (!TOPIC_KEY_RE.test(on)) throw new Error('Bad topic')
  if (!b) throw new Error('Empty comment')
  if (chars(b) > MAX_COMMENT) throw new Error('Comment too long')
  return { id: randomBase64url(9), kind: 'comment', ts: now, body: { on, text: b } }
}

// ---- Validation (Trystero `validate` hook for group rooms) ---------------------------------

// Posts that are signed by their author and can be carried by other members.
export const SIGNED_KINDS = ['topic', 'comment', 'seal', 'dissolve', 'vaultdef', 'vaultnote']
const B64_RE = /^[A-Za-z0-9_-]+$/

// For edits (kinds.js applyChanges): is `body` valid for this group kind?
export const validGroupBody = (kind, body) => validBody({ kind, body })

function validBody(post) {
  const { kind, body } = post
  if (kind === 'topic') {
    return (
      isPlainObject(body) &&
      hasExactly(body, ['title', 'text']) &&
      textOk(body.title, 1, MAX_TITLE) &&
      textOk(body.text, 0, MAX_TOPIC_TEXT)
    )
  }
  // Sealed circle: the creator fixes the member list; a member leaving ends the circle.
  if (kind === 'seal') {
    return (
      isPlainObject(body) &&
      hasExactly(body, ['members']) &&
      Array.isArray(body.members) &&
      body.members.length >= 1 &&
      body.members.length <= MAX_MEMBERS &&
      body.members.every((id) => typeof id === 'string' && USER_ID_RE.test(id))
    )
  }
  if (kind === 'dissolve') return isPlainObject(body) && hasExactly(body, [])
  // Vault: who holds the key pieces, and encrypted notes (only the vault key opens them).
  if (kind === 'vaultdef') {
    return (
      isPlainObject(body) &&
      hasExactly(body, ['vault', 'holders', 'iv', 'ct']) &&
      typeof body.iv === 'string' &&
      body.iv.length === 16 &&
      B64_RE.test(body.iv) &&
      typeof body.ct === 'string' &&
      body.ct.length <= 200 &&
      B64_RE.test(body.ct) &&
      typeof body.vault === 'string' &&
      ID_RE.test(body.vault) &&
      Array.isArray(body.holders) &&
      body.holders.length >= 1 &&
      body.holders.length <= MAX_MEMBERS &&
      body.holders.every((id) => typeof id === 'string' && USER_ID_RE.test(id))
    )
  }
  if (kind === 'vaultnote') {
    return (
      isPlainObject(body) &&
      hasExactly(body, ['vault', 'iv', 'ct']) &&
      typeof body.vault === 'string' &&
      ID_RE.test(body.vault) &&
      typeof body.iv === 'string' &&
      body.iv.length === 16 &&
      B64_RE.test(body.iv) &&
      typeof body.ct === 'string' &&
      body.ct.length <= 3300 &&
      B64_RE.test(body.ct)
    )
  }
  if (kind === 'comment') {
    return (
      isPlainObject(body) &&
      hasExactly(body, ['on', 'text']) &&
      typeof body.on === 'string' &&
      TOPIC_KEY_RE.test(body.on) &&
      textOk(body.text, 1, MAX_COMMENT)
    )
  }
  // Unknown kind: accepted for forward compatibility (≤ 2 KB), never rendered.
  return body !== undefined && jsonBytes(body) <= MAX_UNKNOWN_BODY
}

// v1 posts: { id, kind, ts, body }. v2 posts add the author's signature `sig` (spec v4 D2).
function validPost(post, now) {
  if (!isPlainObject(post)) return false
  const signed = Object.hasOwn(post, 'sig')
  if (
    !hasExactly(post, signed ? ['id', 'kind', 'ts', 'body', 'sig'] : ['id', 'kind', 'ts', 'body'])
  ) {
    return false
  }
  if (signed && (typeof post.sig !== 'string' || !SIG_RE.test(post.sig))) return false
  if (typeof post.id !== 'string' || !ID_RE.test(post.id)) return false
  if (typeof post.kind !== 'string' || !KIND_RE.test(post.kind)) return false
  if (!Number.isSafeInteger(post.ts)) return false
  if (post.ts > now + MAX_FUTURE_MS || post.ts < now - TTL_MS - EXPIRY_GRACE_MS) return false
  return validBody(post)
}

// A carried post (arrives without its author's slot): any kind, as long as it's signed
// (V1 compatibility rule C2: older phones carry kinds they don't understand).
export const validCarriedPost = (post, now) => typeof post?.sig === 'string' && validPost(post, now)

const V1_KEYS = ['v', 'name', 'admitted', 'votes', 'posts']
const V2_KEYS = [...V1_KEYS, 'keys', 'vt', 'vsig']

// keys: { userId: postKey } for members this person knows (spec v4 D2).
const validKeys = (keys) =>
  isPlainObject(keys) &&
  Object.keys(keys).length <= MAX_MEMBERS &&
  Object.entries(keys).every(
    ([id, pub]) => USER_ID_RE.test(id) && typeof pub === 'string' && POST_KEY_RE.test(pub),
  )

export function validateGroupSlot(value, now) {
  if (!isPlainObject(value)) return false
  if (value.v === 2) {
    if (!hasExactly(value, V2_KEYS) || !validKeys(value.keys)) return false
    if (!Number.isSafeInteger(value.vt) || value.vt < 0 || value.vt > now + MAX_FUTURE_MS)
      return false
    if (typeof value.vsig !== 'string' || !(value.vsig === '' || SIG_RE.test(value.vsig)))
      return false
  } else if (value.v !== 1 || !hasExactly(value, V1_KEYS)) {
    return false
  }
  if (typeof value.name !== 'string') return false
  if (!textOk(value.name.trim(), 1, MAX_NAME)) return false
  const { admitted, votes, posts } = value
  if (!Array.isArray(admitted) || admitted.length > MAX_MEMBERS) return false
  if (!admitted.every((id) => typeof id === 'string' && USER_ID_RE.test(id))) return false
  if (!isPlainObject(votes)) return false
  const voteKeys = Object.keys(votes)
  if (voteKeys.length > MAX_VOTES) return false
  if (!voteKeys.every((k) => TOPIC_KEY_RE.test(k) && (votes[k] === 1 || votes[k] === -1))) {
    return false
  }
  // Posts: shape only here; cleanGroupSlot() drops bad ones individually (rule C1).
  if (!Array.isArray(posts) || posts.length > MAX_POSTS) return false
  return jsonBytes(value) <= MAX_SLOT_BYTES
}

// The group slot with only its valid posts (first of any duplicate id).
export function cleanGroupSlot(value, now) {
  const ids = new Set()
  const posts = value.posts.filter((post) => {
    if (!validPost(post, now) || ids.has(post.id)) return false
    ids.add(post.id)
    return true
  })
  return posts.length === value.posts.length ? value : { ...value, posts }
}

// ---- Building our own slot -----------------------------------------------------------------

export const emptyGroupSlot = (name) => ({
  v: 2,
  name,
  admitted: [],
  keys: {},
  votes: {},
  vt: 0,
  vsig: '',
  posts: [],
})

// Keep posts within retention, the newest MAX_POSTS, and the whole slot under budget
// (oldest go first). Votes: at most MAX_VOTES, only for topics still visible to us.
export function fitGroupSlot(slot, now, keepMs = TTL_MS, liveTopics = null) {
  const keepFrom = now - Math.min(keepMs, TTL_MS)
  let posts = slot.posts
    .filter((p) => p.ts >= keepFrom)
    .sort((a, b) => a.ts - b.ts)
    .slice(-MAX_POSTS)
  let votes = Object.entries(slot.votes)
  if (liveTopics) votes = votes.filter(([k]) => liveTopics.has(k))
  votes = Object.fromEntries(votes.slice(-MAX_VOTES))
  let next = { ...slot, votes, posts }
  while (next.posts.length && jsonBytes(next) > GROUP_SLOT_BUDGET) {
    posts = posts.slice(1)
    next = { ...next, posts }
  }
  return next
}

// ---- Membership ----------------------------------------------------------------------------

// Everyone we know is a member, plus anyone a member admitted, repeated until nothing changes.
// Capped at MAX_MEMBERS (earliest known first). `slots`: userId -> latest group slot.
export function closeMembership(known, slots) {
  const members = new Set(known)
  let grew = true
  while (grew) {
    grew = false
    for (const id of [...members]) {
      for (const added of slots.get(id)?.admitted ?? []) {
        if (members.size >= MAX_MEMBERS) return [...members]
        if (!members.has(added)) {
          members.add(added)
          grew = true
        }
      }
    }
  }
  return [...members]
}

// ---- What the screen shows -----------------------------------------------------------------

// `seen`: Map key -> { userId, id, kind, ts, body } (same store as 1:1 chats).
// `votes`: Map userId -> { [topicKey]: ±1 }. Only members' posts and votes count.
export function score(votes, key, members) {
  let up = 0
  let down = 0
  for (const id of members) {
    const v = votes.get(id)?.[key]
    if (v === 1) up++
    if (v === -1) down++
  }
  return { up, down, score: up - down }
}

// Helpful posts stay near the top a little longer (Mike, 2026-11-23: not a popularity contest).
export const HELPFUL_BOOST_MS = 6 * 60 * 60 * 1000
export const MAX_BOOST_MS = 2 * 24 * 60 * 60 * 1000

// Topics, newest activity info included. sort 'calm' = newest, helpful ones linger (see below);
// 'new' = newest; 'top' = score, then newest.
export function topicList(seen, votes, { members, now, keepMs = TTL_MS, sort = 'top' }) {
  const memberSet = new Set(members)
  const keepFrom = now - Math.min(keepMs, TTL_MS)
  const visible = [...seen.values()].filter((p) => memberSet.has(p.userId) && p.ts >= keepFrom)
  const topics = visible.filter((p) => p.kind === 'topic')
  const commentsOn = new Map()
  for (const c of visible) {
    if (!isThreadPost(c)) continue
    const list = commentsOn.get(c.body.on) ?? []
    list.push(c)
    commentsOn.set(c.body.on, list)
  }
  const rows = topics.map((t) => {
    const key = topicKey(t)
    const comments = commentsOn.get(key) ?? []
    return {
      ...t,
      key,
      ...score(votes, key, members),
      comments: comments.length,
      lastActivity: Math.max(t.ts, ...comments.map((c) => c.ts)),
    }
  })
  const newest = (a, b) => b.ts - a.ts || (a.key < b.key ? -1 : 1)
  // 'calm' (the default): newest first, but each "Helpful" counts as if the post were
  // HELPFUL_BOOST_MS newer, up to MAX_BOOST_MS. "Not sure" never pushes anything down.
  const lift = (t) => t.ts + Math.min(t.up * HELPFUL_BOOST_MS, MAX_BOOST_MS)
  const calm = (a, b) => lift(b) - lift(a) || newest(a, b)
  return rows.sort(
    sort === 'new' ? newest : sort === 'calm' ? calm : (a, b) => b.score - a.score || newest(a, b),
  )
}

// A topic's thread: comments, and replies to a comment or the topic (CAMPFIRE_V1.md 5.4).
const isThreadPost = (p) =>
  (p.kind === 'comment' || p.kind === 'reply') &&
  isPlainObject(p.body) &&
  typeof p.body.on === 'string'

export function commentsFor(seen, key, { members, now, keepMs = TTL_MS }) {
  const memberSet = new Set(members)
  const keepFrom = now - Math.min(keepMs, TTL_MS)
  return [...seen.values()]
    .filter(
      (p) => isThreadPost(p) && p.body.on === key && memberSet.has(p.userId) && p.ts >= keepFrom,
    )
    .sort((a, b) => a.ts - b.ts || (a.id < b.id ? -1 : 1))
}

// ---- Circles (2026-11-21) ----------------------------------------------------------------

// Sealed circle state from the posts we hold: sealed = the member list the creator fixed
// (latest seal), ended = the first member of that list who left after sealing.
export function circleState(seen, group) {
  if (group?.type !== 'sealed') return { sealed: null, ended: null }
  let seal = null
  for (const p of seen.values()) {
    if (p.kind === 'seal' && p.userId === group.createdBy && (!seal || p.ts > seal.ts)) seal = p
  }
  if (!seal) return { sealed: null, ended: null }
  const sealed = [...new Set(seal.body.members)]
  let ended = null
  for (const p of seen.values()) {
    if (p.kind !== 'dissolve' || !sealed.includes(p.userId) || p.ts < seal.ts) continue
    if (!ended || p.ts < ended.ts) ended = { by: p.userId, ts: p.ts }
  }
  return { sealed, ended }
}

// Close circle: membership must come out the same on every phone. Start from the creator and
// add people in a fixed order (the order the creator lists them, then the rest sorted), each
// only if they and every member so far have met (both "met" lists include each other).
// `met`: Map userId -> list of people that person's app says it's paired with (remembered
// from their slots, so a member being offline doesn't change the answer).
export function closeCircleMembers(createdBy, met) {
  const members = [createdBy]
  const knows = (a, b) => (met.get(a) ?? []).includes(b)
  const creatorOrder = met.get(createdBy) ?? []
  const everyone = new Set(creatorOrder)
  for (const list of met.values()) for (const id of list) everyone.add(id)
  const rest = [...everyone].filter((id) => !creatorOrder.includes(id)).sort()
  const order = [...creatorOrder, ...rest].filter((id) => id !== createdBy)
  let grew = true
  while (grew && members.length < MAX_MEMBERS) {
    grew = false
    for (const c of order) {
      if (members.includes(c)) continue
      if (members.every((m) => knows(m, c) && knows(c, m))) {
        members.push(c)
        grew = true
        break
      }
    }
  }
  return members
}

// Who still has to meet a candidate (for "waiting" messages).
export function notYetMet(candidate, members, met) {
  return members.filter(
    (m) => !(met.get(m) ?? []).includes(candidate) || !(met.get(candidate) ?? []).includes(m),
  )
}
