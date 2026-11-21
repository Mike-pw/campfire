// Carrying copies inside a group (spec v4 D2): PURE functions, unit-tested.
//
// When two members meet in the group room, each sends an inventory ("carry:have"): which signed
// posts it holds per author, and the timestamp of each member's votes it holds. The other side
// answers with what's missing ("carry:give"). Everything received is verified by the caller
// (signature with the author's vouched post key, member check, post rules) before use.
import { USER_ID_RE } from './pairing.js'
import { SIGNED_KINDS } from './forum.js'
import { POST_KEY_RE, SIG_RE } from './signing.js'

const ID_RE = /^[A-Za-z0-9_-]{12}$/
export const MAX_CARRY_PER_AUTHOR = 50
export const MAX_GIVE_POSTS = 300
export const MAX_GIVE_BYTES = 256 * 1024
const MAX_AUTHORS = 20

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v)
const bytes = (v) => new TextEncoder().encode(JSON.stringify(v)).length

// What we hold: signed topics/comments from members, within retention, newest per author first.
function held(seen, members, keepFrom) {
  const memberSet = new Set(members)
  const byAuthor = new Map()
  for (const p of seen.values()) {
    if (!memberSet.has(p.userId) || !p.sig || p.ts < keepFrom) continue
    if (!SIGNED_KINDS.includes(p.kind)) continue
    if (!byAuthor.has(p.userId)) byAuthor.set(p.userId, [])
    byAuthor.get(p.userId).push(p)
  }
  for (const list of byAuthor.values())
    list.sort((a, b) => b.ts - a.ts).splice(MAX_CARRY_PER_AUTHOR)
  return byAuthor
}

// voteMeta: Map userId -> { votes, vt, vsig }
export function inventory(seen, voteMeta, { members, keepFrom }) {
  const p = {}
  for (const [author, list] of held(seen, members, keepFrom)) p[author] = list.map((x) => x.id)
  const v = {}
  for (const id of members) {
    const meta = voteMeta.get(id)
    if (meta?.vsig) v[id] = meta.vt
  }
  return { p, v }
}

export function validInventory(inv) {
  if (!isObj(inv) || !isObj(inv.p) || !isObj(inv.v)) return false
  const authors = Object.entries(inv.p)
  if (authors.length > MAX_AUTHORS || Object.keys(inv.v).length > MAX_AUTHORS) return false
  return (
    authors.every(
      ([a, ids]) =>
        USER_ID_RE.test(a) &&
        Array.isArray(ids) &&
        ids.length <= MAX_CARRY_PER_AUTHOR &&
        ids.every((id) => typeof id === 'string' && ID_RE.test(id)),
    ) && Object.entries(inv.v).every(([a, vt]) => USER_ID_RE.test(a) && Number.isSafeInteger(vt))
  )
}

// What `their` inventory lacks that we hold. Skips the peer's own posts and votes (they have
// those). Capped by count and bytes; newest first.
export function missingFor(their, peerUserId, seen, voteMeta, { members, keepFrom }) {
  const posts = []
  for (const [author, list] of held(seen, members, keepFrom)) {
    if (author === peerUserId) continue
    const has = new Set(their.p[author] ?? [])
    for (const p of list) {
      if (!has.has(p.id))
        posts.push({ a: author, id: p.id, kind: p.kind, ts: p.ts, body: p.body, sig: p.sig })
    }
  }
  posts.sort((x, y) => y.ts - x.ts)
  const votes = []
  for (const id of members) {
    const meta = voteMeta.get(id)
    if (id === peerUserId || !meta?.vsig) continue
    if ((their.v[id] ?? -1) < meta.vt)
      votes.push({ a: id, vt: meta.vt, votes: meta.votes, vsig: meta.vsig })
  }
  const give = { p: [], v: votes }
  for (const p of posts.slice(0, MAX_GIVE_POSTS)) {
    give.p.push(p)
    if (bytes(give) > MAX_GIVE_BYTES) {
      give.p.pop()
      break
    }
  }
  return give
}

// Shape only; the caller verifies signatures and post rules.
export function validGive(give) {
  if (!isObj(give) || !Array.isArray(give.p) || !Array.isArray(give.v)) return false
  if (give.p.length > MAX_GIVE_POSTS || give.v.length > MAX_AUTHORS) return false
  return (
    give.p.every(
      (p) => isObj(p) && USER_ID_RE.test(p.a) && typeof p.sig === 'string' && SIG_RE.test(p.sig),
    ) &&
    give.v.every(
      (v) =>
        isObj(v) &&
        USER_ID_RE.test(v.a) &&
        Number.isSafeInteger(v.vt) &&
        isObj(v.votes) &&
        typeof v.vsig === 'string' &&
        SIG_RE.test(v.vsig),
    )
  )
}

// Learn members' post keys. An author's own slot is authoritative for their key; keys vouched
// by other members only fill gaps. Returns the updated map and whether anything changed.
export function learnKeys(known, ownerId, slotKeys, members) {
  const next = { ...known }
  let changed = false
  const own = slotKeys?.[ownerId]
  if (own && POST_KEY_RE.test(own) && next[ownerId] !== own) {
    next[ownerId] = own
    changed = true
  }
  if (members.includes(ownerId)) {
    for (const [id, pub] of Object.entries(slotKeys ?? {})) {
      if (id === ownerId || next[id] || !members.includes(id) || !POST_KEY_RE.test(pub)) continue
      next[id] = pub
      changed = true
    }
  }
  return { keys: next, changed }
}
