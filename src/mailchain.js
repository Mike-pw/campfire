// Changing keys for carried 1:1 messages (docs/CHANGING_KEYS.md, CAMPFIRE_V1.md D11).
//
// Each friendship keeps a key chain: the key for day d+1 is made from day d's by a one-way step,
// and a phone keeps only the days an envelope can still be around, so older keys are gone for
// good. Whenever the two phones are online together they start a fresh chain from a new ECDH
// exchange, a secret that never leaves either phone and is never in the recovery backup.
//
// Once a friendship has a chain (or this phone was restored, or the friend moved phones) the old
// fixed key from the pair secret is never used again for it, either way: the pair secret is in
// the backup, so anyone who rebuilt it could otherwise read, or forge, carried messages.
// PURE except for WebCrypto; unit-tested.
import { derive, fromBase64url, toBase64url } from './crypto.js'

export const KEEP_DAYS = 8 // today − 8 … today + 1: the 7-day expiry plus clock skew
export const MAX_EPOCHS = 6 // the current chain plus a few recent ones still opening old copies
const PUB_RE = /^[A-Za-z0-9_-]{87}$/ // raw P-256 public key, 65 bytes
const KEY_RE = /^[A-Za-z0-9_-]{43}$/
const ID_RE = /^[A-Za-z0-9_-]{12}$/

const step = (key) => derive('campfire/mailbox-chain/v2', key)
const isDay = (d) => Number.isSafeInteger(d) && d >= 0

// ---- State -------------------------------------------------------------------------------------
// entry = { strict: true, epochs: [{ id, start, d, k, until? }] }
//   start = the chain's first day · k = the key for day d (the oldest day still kept)
//   until = the day a newer chain replaced it (kept only to open copies already on their way)

const validEpoch = (e) =>
  e !== null &&
  typeof e === 'object' &&
  ID_RE.test(e.id) &&
  isDay(e.start) &&
  isDay(e.d) &&
  e.d >= e.start &&
  KEY_RE.test(e.k) &&
  (e.until === undefined || isDay(e.until)) &&
  (e.at === undefined || isDay(e.at))

export function cleanChains(value) {
  const out = {}
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return out
  for (const [id, entry] of Object.entries(value)) {
    if (!/^[A-Za-z0-9_-]{22}$/.test(id) || entry === null || typeof entry !== 'object') continue
    const epochs = Array.isArray(entry.epochs) ? entry.epochs.filter(validEpoch) : []
    out[id] = { strict: true, epochs: epochs.slice(-MAX_EPOCHS) }
  }
  return out
}

export const current = (entry) => entry?.epochs?.at(-1) ?? null

// Step every chain forward to today − KEEP_DAYS, destroying older day keys, and drop replaced
// chains nothing can still be waiting for.
export async function advance(entry, today) {
  if (!entry) return entry
  const oldest = today - KEEP_DAYS
  const epochs = []
  const list = entry.epochs ?? []
  for (const [i, e] of list.entries()) {
    const latest = i === list.length - 1
    if (!latest && e.until !== undefined && e.until < oldest) continue
    let { k, d } = e
    while (d < oldest) {
      k = await step(k)
      d++
    }
    epochs.push({ ...e, k, d })
  }
  return { strict: true, epochs: epochs.slice(-MAX_EPOCHS) }
}

// The key for one day of a chain (null if that day was already destroyed or is too far ahead).
export async function dayKey(epoch, day) {
  if (!epoch || day < epoch.d || day - epoch.d > KEEP_DAYS + 2) return null
  let k = epoch.k
  for (let d = epoch.d; d < day; d++) k = await step(k)
  return k
}

// ---- Fresh start (ECDH while both are online) --------------------------------------------------

export async function newKeyPair() {
  const pair = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, false, [
    'deriveBits',
  ])
  const pub = toBase64url(new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey)))
  return { priv: pair.privateKey, pub }
}

export const validFresh = (m) =>
  m !== null &&
  typeof m === 'object' &&
  PUB_RE.test(m.pub) &&
  isDay(m.day) &&
  (m.re === null || PUB_RE.test(m.re))

// A new chain from my one-time key and theirs. Both sides get the same one: the public keys are
// sorted, and it starts on the earlier of the two days they proposed. The pair secret is mixed
// in too, so the chain belongs to this friendship and no other.
export async function freshEpoch({ mine, myDay, theirPub, theirDay, pairSecret }) {
  const theirs = await crypto.subtle.importKey(
    'raw',
    fromBase64url(theirPub),
    { name: 'ECDH', namedCurve: 'P-256' },
    false,
    [],
  )
  const bits = await crypto.subtle.deriveBits({ name: 'ECDH', public: theirs }, mine.priv, 256)
  const pubs = [mine.pub, theirPub].sort()
  const start = Math.min(myDay, theirDay)
  const k = await derive(
    'campfire/mailbox-fresh/v2',
    toBase64url(new Uint8Array(bits)),
    pairSecret,
    ...pubs,
    String(start),
  )
  const id = (await derive('campfire/mailbox-epoch-id/v2', k)).slice(0, 12)
  return { id, start, d: start, k }
}

// Add a fresh chain (once: the same exchange seen twice changes nothing).
// `at` = the day this phone made it (the start can be a day earlier, from the friend's clock).
export function addEpoch(entry, epoch, today) {
  const epochs = [...(entry?.epochs ?? [])]
  if (epochs.some((e) => e.id === epoch.id)) return { strict: true, epochs }
  const prev = epochs.at(-1)
  if (prev) epochs[epochs.length - 1] = { ...prev, until: today }
  epochs.push({ ...epoch, at: today })
  return { strict: true, epochs: epochs.slice(-MAX_EPOCHS) }
}

// Fresh keys at most once a day per friendship, when we meet.
export const wantsFresh = (entry, today) => {
  const e = current(entry)
  return (e?.at ?? e?.start ?? -1) < today
}

// The exchange, for one phone. deps: today() · read(friendId) entry · write(friendId, entry) ·
// send(friendId, message) · secretOf(friendId) pair secret or null · onEpoch(friendId, epoch)
// optional, told of each new chain (main.js reseals older friendships from it). One-time key pairs live in
// memory only. Rule: answer every message unless it already answers mine, so both sides end up
// with both halves even if they start at once or the first message is lost.
export function freshExchange(deps) {
  const pending = new Map() // friendId -> { mine, day }
  const mineFor = async (friendId, today) => {
    const have = pending.get(friendId)
    if (have?.day === today) return have
    const made = { mine: await newKeyPair(), day: today }
    pending.set(friendId, made)
    return made
  }
  return {
    // `force`: even if we already made a chain today (a friendship waiting to be sealed).
    async start(friendId, force = false) {
      const today = deps.today()
      if (!force && !wantsFresh(deps.read(friendId), today)) return
      const { mine, day } = await mineFor(friendId, today)
      await deps.send(friendId, { pub: mine.pub, day, re: null })
    },
    async receive(friendId, data) {
      const pairSecret = deps.secretOf(friendId)
      const today = deps.today()
      if (!pairSecret || !validFresh(data) || Math.abs(data.day - today) > 1) return
      const { mine, day } = await mineFor(friendId, today)
      const epoch = await freshEpoch({
        mine,
        myDay: day,
        theirPub: data.pub,
        theirDay: data.day,
        pairSecret,
      })
      deps.write(friendId, addEpoch(deps.read(friendId), epoch, today))
      deps.onEpoch?.(friendId, epoch)
      if (data.re !== mine.pub) await deps.send(friendId, { pub: mine.pub, day, re: data.pub })
    },
  }
}

// ---- Which keys to use -------------------------------------------------------------------------

// Sealing for a friend: today's key of the current chain, 'v1' (the old fixed key, only for a
// friendship that never had a chain) or null (wait: carried copies resume after we next meet).
export async function sealKey(entry, today) {
  if (!entry) return 'v1'
  const e = current(entry)
  if (!e) return null
  return dayKey(e, Math.max(today, e.d))
}

// The day keys I should watch for, for one friend: every kept chain, today − 8 … today + 1.
export async function openKeys(entry, today) {
  const keys = []
  for (const e of entry?.epochs ?? []) {
    let k = e.k
    for (let d = e.d; d <= today + 1; d++) {
      if (d >= today - KEEP_DAYS) keys.push({ day: d, key: k })
      k = await step(k)
    }
  }
  return keys
}
