// 1:1 messages carried by friends (CAMPFIRE_V1.md 5.4, "1:1 envelopes"): so a message arrives
// even if you and your friend are never online at the same time.
//
// The sender seals a copy of each message for the friend: AES-GCM with a key only the two of
// them can derive (from their pair secret), labelled with a tag that changes every day and means
// nothing to anyone else. Friends' phones keep a small pool of these envelopes and share the
// whole pool with everyone they meet. Nobody asks for "their" envelopes (that would reveal who
// talks to whom): each phone quietly checks which envelopes it can open.
// PURE except for WebCrypto; unit-tested.
import { derive, fromBase64url, randomBase64url, toBase64url } from './crypto.js'
import { openKeys } from './mailchain.js'

const DAY = 24 * 60 * 60 * 1000
export const KEEP_MS = 7 * DAY
export const MAX_POOL = 200
export const MAX_POOL_BYTES = 1024 * 1024
export const MAX_GIVE = 40 // envelopes per message
const enc = new TextEncoder()
const ID_RE = /^[A-Za-z0-9_-]{12}$/
const TAG_RE = /^[A-Za-z0-9_-]{22}$/
const IV_RE = /^[A-Za-z0-9_-]{16}$/
const CT_RE = /^[A-Za-z0-9_-]{1,12000}$/
const bytes = (v) => enc.encode(JSON.stringify(v)).length

export const validEnvelope = (e) =>
  e !== null &&
  typeof e === 'object' &&
  Object.keys(e).length === 5 &&
  ID_RE.test(e.id) &&
  TAG_RE.test(e.tag) &&
  IV_RE.test(e.iv) &&
  typeof e.ct === 'string' &&
  CT_RE.test(e.ct) &&
  Number.isSafeInteger(e.exp)

// The tag a pair's envelopes carry on a given day (UTC day number).
export async function tagFor(pairSecret, day) {
  return (await derive('campfire/mailbox-tag/v1', pairSecret, String(day))).slice(0, 22)
}
export const dayOf = (ts) => Math.floor(ts / DAY)

// v2 (mailchain.js): tag and key come from that day's key of the friendship's chain.
const tagV2 = async (dayKey) => (await derive('campfire/mailbox-tag/v2', dayKey)).slice(0, 22)

async function keyFor(pairSecret, dayKey = null) {
  const raw = fromBase64url(
    dayKey
      ? await derive('campfire/mailbox-key/v2', dayKey)
      : await derive('campfire/mailbox-key/v1', pairSecret),
  )
  return crypto.subtle.importKey('raw', raw.slice(0, 32), 'AES-GCM', false, ['encrypt', 'decrypt'])
}

// Round the size up, so an envelope's length doesn't show a short reply from a long message.
// The padding is an extra field, which older apps ignore when they open it.
const SIZES = [512, 1024, 2048, 4096]
export function padded(value) {
  const size = SIZES.find((n) => bytes({ ...value, pad: '' }) <= n)
  if (!size) return JSON.stringify(value) // rare and large: left as it is
  return JSON.stringify({ ...value, pad: ' '.repeat(size - bytes({ ...value, pad: '' })) })
}

// Seal one of my posts for one friend. `from` = my userId (inside, so only they see it).
// With `dayKey` (today's key of our chain) it's v2; without, the old fixed key (v1).
export async function seal(pairSecret, from, post, now, dayKey = null) {
  const tag = dayKey ? await tagV2(dayKey) : await tagFor(pairSecret, dayOf(now))
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const plain = enc.encode(padded({ from, post }))
  const ct = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv, additionalData: enc.encode(tag) },
    await keyFor(pairSecret, dayKey),
    plain,
  )
  return {
    id: randomBase64url(9),
    tag,
    iv: toBase64url(iv),
    ct: toBase64url(new Uint8Array(ct)),
    exp: now + KEEP_MS,
  }
}

// Tags I should look for: each friend's, for the days an envelope can still be around.
// `chains` (mailchain.js, by userId): a friendship with an entry only ever uses its chain; the
// fixed v1 key is watched for only with friends who never had one (older apps).
// Returns Map tag -> contact (with `mbKey`, the day key, for v2).
export async function myTags(contacts, now, chains = {}) {
  const out = new Map()
  const today = dayOf(now)
  for (const c of contacts) {
    const entry = chains[c.userId]
    if (entry) {
      for (const { key } of await openKeys(entry, today))
        out.set(await tagV2(key), { ...c, mbKey: key })
      continue
    }
    for (let d = today - 8; d <= today + 1; d++) out.set(await tagFor(c.pairSecret, d), c)
  }
  return out
}

// Open an envelope addressed to me (its tag matched `contact`). Returns { from, post } or null.
export async function open(contact, envelope) {
  try {
    const plain = await crypto.subtle.decrypt(
      {
        name: 'AES-GCM',
        iv: fromBase64url(envelope.iv),
        additionalData: enc.encode(envelope.tag),
      },
      await keyFor(contact.pairSecret, contact.mbKey ?? null),
      fromBase64url(envelope.ct),
    )
    const value = JSON.parse(new TextDecoder().decode(plain))
    // Only the friend could have sealed it (or I did, for them): the AEAD key proves the pair.
    if (value?.from !== contact.userId || typeof value.post !== 'object') return null
    return { from: value.from, post: value.post }
  } catch {
    return null
  }
}

// ---- The pool of envelopes I carry -------------------------------------------------------------

// Keep within limits: unexpired, newest first, ≤ MAX_POOL and ≤ MAX_POOL_BYTES.
export function trim(pool, now) {
  const kept = [...pool.values()]
    .filter((e) => e.exp > now && e.exp <= now + KEEP_MS + DAY)
    .sort((a, b) => b.exp - a.exp)
  const out = new Map()
  let size = 0
  for (const e of kept) {
    const n = bytes(e)
    if (out.size >= MAX_POOL || size + n > MAX_POOL_BYTES) break
    out.set(e.id, e)
    size += n
  }
  return out
}

// What someone with `theirIds` is missing from my pool (newest first, in messages of MAX_GIVE).
export function missing(pool, theirIds) {
  const have = new Set(theirIds)
  const list = [...pool.values()].filter((e) => !have.has(e.id)).sort((a, b) => b.exp - a.exp)
  const chunks = []
  for (let i = 0; i < list.length; i += MAX_GIVE) chunks.push(list.slice(i, i + MAX_GIVE))
  return chunks
}

export const validHave = (ids) =>
  Array.isArray(ids) &&
  ids.length <= MAX_POOL &&
  ids.every((id) => typeof id === 'string' && ID_RE.test(id))
export const validGive = (envs) =>
  Array.isArray(envs) && envs.length <= MAX_GIVE && envs.every(validEnvelope)
