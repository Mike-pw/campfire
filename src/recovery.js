// Social recovery and moving to a new phone (CAMPFIRE_V1.md 8b, approved 2026-11-22).
// PURE except for WebCrypto; unit-tested.
//
// A phone's identity key can never be exported, so a backup can't carry "you" bit for bit.
// What it carries: your name, face, friends (ids, names, pair secrets) and groups (secrets,
// members). It's sealed with a random recovery key; every friend you met in person holds the
// sealed backup plus one Shamir piece of that key. Meet enough of them on a new phone and it
// opens. The new phone has a new identity; it tells each friend "I moved" in a way only the real
// you could (move proofs below), and friends compare words when they next meet.
import { derive, fromBase64url, randomBase64url, toBase64url } from './crypto.js'
import { USER_ID_RE } from './pairing.js'
import { combine, split } from './shamir.js'

const enc = new TextEncoder()
const dec = new TextDecoder()
const BID_RE = /^[A-Za-z0-9_-]{12}$/
const KEY_B64_RE = /^[A-Za-z0-9_-]{43}$/
const IV_RE = /^[A-Za-z0-9_-]{16}$/
export const MAX_BACKUP_CT = 256 * 1024 // base64url chars (~190 KB sealed)
export const MIN_FRIENDS = 2

// How many pieces it takes (Mike, locked 2026-11-22): any 3 of your friends met in person;
// both, if you have exactly 2. Never 1: one friend alone could restore "you". Kept at 3 for big
// circles too: easy to explain and to gather, and faking a move still means fooling your other
// friends when they compare words. (Pieces with k up to 5 stay valid, for forward compatibility.)
// null = not enough friends met in person yet for recovery to work at all.
export function thresholdFor(n) {
  if (!Number.isSafeInteger(n) || n < MIN_FRIENDS) return null
  return n === 2 ? 2 : 3
}

// When you choose your recovery friends yourself (Mike, 2026-12-05), like a recovery contact:
// 2 or 3 chosen → any 2; 4 or more → any 3. Never 1.
export const MAX_CHOSEN = 7
export function thresholdForChosen(n) {
  if (!Number.isSafeInteger(n) || n < MIN_FRIENDS || n > MAX_CHOSEN) return null
  return n <= 3 ? 2 : 3
}

// ---- What's in a backup --------------------------------------------------------------------

// Members' public post keys are left out (they're relearned from the group room).
// `oldMoveSecrets`: the last few replaced ones, so a friend who hasn't heard the newest
// commitment yet (recovery.js pairScope) still accepts the move. Older apps ignore the field.
export const MAX_OLD_MOVE_SECRETS = 3
export function makeBackup({ me, contacts, groups, moveSecret, oldMoveSecrets = [] }, now) {
  return {
    v: 1,
    ts: now,
    me: { userId: me.userId, name: me.name, ...(me.face ? { face: me.face } : {}) },
    moveSecret,
    ...(oldMoveSecrets.length
      ? { oldMoveSecrets: oldMoveSecrets.slice(-MAX_OLD_MOVE_SECRETS) }
      : {}),
    contacts: contacts.map((c) => ({
      userId: c.userId,
      name: c.name,
      pairSecret: c.pairSecret,
      addedAt: c.addedAt,
      ...(c.via ? { via: c.via } : {}),
    })),
    groups: groups.map((g) => ({
      id: g.id,
      name: g.name,
      secret: g.secret,
      createdBy: g.createdBy,
      members: g.members,
      names: g.names ?? {},
      type: g.type ?? 'open',
      addedAt: g.addedAt,
    })),
  }
}

// What decides "the backup changed, hand out a new one": who your friends are and which groups
// you're in. Names, faces and group member lists ride along but don't trigger a new one on their
// own (they change often and are relearned once you reconnect).
export function backupFingerprint(backup) {
  return JSON.stringify([
    backup.me.userId,
    backup.me.name,
    backup.contacts.map((c) => [c.userId, c.pairSecret, c.via ?? '']).sort(),
    backup.groups.map((g) => [g.id, g.secret]).sort(),
  ])
}

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v)

// Shape check of an opened backup. Each contact and group is checked again when restored.
export function validBackup(b) {
  return (
    isObj(b) &&
    b.v === 1 &&
    Number.isSafeInteger(b.ts) &&
    isObj(b.me) &&
    USER_ID_RE.test(b.me.userId) &&
    typeof b.me.name === 'string' &&
    KEY_B64_RE.test(b.moveSecret) &&
    Array.isArray(b.contacts) &&
    b.contacts.every((c) => isObj(c) && USER_ID_RE.test(c.userId)) &&
    Array.isArray(b.groups) &&
    b.groups.every((g) => isObj(g) && typeof g.secret === 'string')
  )
}

// ---- Sealing and handing out pieces ----------------------------------------------------------

const aad = (bid) => enc.encode(`campfire/backup/v1:${bid}`)
const aesKey = (raw) =>
  crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt'])

// One "generation": a fresh recovery key, the backup sealed with it, and one piece per friend.
// Returns { bid, ts, k, n, iv, ct, pieces: Map userId -> piece } where each piece is exactly
// what that friend keeps for you (see validPiece).
export async function newGeneration(backup, friendIds, now, k = thresholdFor(friendIds.length)) {
  const n = friendIds.length
  if (!k || k < 2 || k > n) throw new Error('Not enough friends')
  const key = crypto.getRandomValues(new Uint8Array(32))
  const bid = randomBase64url(9)
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const ct = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv, additionalData: aad(bid) },
    await aesKey(key),
    enc.encode(JSON.stringify(backup)),
  )
  const sealed = { iv: toBase64url(iv), ct: toBase64url(new Uint8Array(ct)) }
  if (sealed.ct.length > MAX_BACKUP_CT) throw new Error('Backup too large')
  const shares = split(key, n, k)
  key.fill(0)
  const pieces = new Map()
  friendIds.forEach((id, i) => {
    pieces.set(id, {
      v: 1,
      bid,
      ts: now,
      k,
      x: shares[i].x,
      y: toBase64url(shares[i].y),
      ...sealed,
    })
  })
  return { bid, ts: now, k, n, ...sealed, pieces }
}

// A piece as a friend keeps it (and hands it back when you recover).
export const validPiece = (p) =>
  isObj(p) &&
  Object.keys(p).length === 8 &&
  p.v === 1 &&
  BID_RE.test(p.bid) &&
  Number.isSafeInteger(p.ts) &&
  Number.isSafeInteger(p.k) &&
  p.k >= MIN_FRIENDS &&
  p.k <= 5 &&
  Number.isSafeInteger(p.x) &&
  p.x >= 1 &&
  p.x <= 255 &&
  KEY_B64_RE.test(p.y) &&
  IV_RE.test(p.iv) &&
  typeof p.ct === 'string' &&
  p.ct.length <= MAX_BACKUP_CT &&
  /^[A-Za-z0-9_-]+$/.test(p.ct)

// Pieces collected on a new phone (from friends, any generations). Opens the newest generation
// that has enough pieces. Returns the backup, or null if none can be opened yet.
export async function openPieces(pieces) {
  const byBid = new Map()
  for (const p of pieces) {
    if (!validPiece(p)) continue
    if (!byBid.has(p.bid)) byBid.set(p.bid, new Map())
    byBid.get(p.bid).set(p.x, p) // one per x
  }
  const ready = [...byBid.values()]
    .map((m) => [...m.values()])
    .filter((list) => list.length >= list[0].k)
    .sort((a, b) => b[0].ts - a[0].ts)
  for (const list of ready) {
    const first = list[0]
    // Everything but the share must match, or someone handed over a mismatched piece.
    const same = list.filter((p) => p.k === first.k && p.iv === first.iv && p.ct === first.ct)
    if (same.length < first.k) continue
    let key
    try {
      key = combine(same.map((p) => ({ x: p.x, y: fromBase64url(p.y) })))
      const plain = await crypto.subtle.decrypt(
        { name: 'AES-GCM', iv: fromBase64url(first.iv), additionalData: aad(first.bid) },
        await aesKey(key),
        fromBase64url(first.ct),
      )
      const backup = JSON.parse(dec.decode(plain))
      if (validBackup(backup)) return backup
    } catch {
      // a bad piece among them: try the next generation
    } finally {
      key?.fill(0)
    }
  }
  return null
}

// Moving to a new phone in person: the old phone hands over the backup itself, sealed with the
// session secret of the code the new phone shows (so only the phone that scanned it can open it).
const moveKey = async (sessionSecret) =>
  aesKey(fromBase64url(await derive('campfire/move-handover/v1', sessionSecret)))

export async function sealHandover(sessionSecret, backup) {
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const ct = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv, additionalData: enc.encode('campfire/move-handover/v1') },
    await moveKey(sessionSecret),
    enc.encode(JSON.stringify(backup)),
  )
  return { iv: toBase64url(iv), ct: toBase64url(new Uint8Array(ct)) }
}

export async function openHandover(sessionSecret, sealed) {
  try {
    const plain = await crypto.subtle.decrypt(
      {
        name: 'AES-GCM',
        iv: fromBase64url(sealed.iv),
        additionalData: enc.encode('campfire/move-handover/v1'),
      },
      await moveKey(sessionSecret),
      fromBase64url(sealed.ct),
    )
    const backup = JSON.parse(dec.decode(plain))
    return validBackup(backup) ? backup : null
  } catch {
    return null
  }
}

// Pieces travel to the new phone sealed with the session secret of the recovery code it shows,
// bound to who gave it and to whom.
const sessionKey = async (sessionSecret) =>
  aesKey(fromBase64url(await derive('campfire/recovery-session/v1', sessionSecret)))

export async function sealPiece(sessionSecret, { to, giver }, piece) {
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const ct = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv, additionalData: enc.encode(`${to}:${giver}`) },
    await sessionKey(sessionSecret),
    enc.encode(JSON.stringify(piece)),
  )
  return { iv: toBase64url(iv), ct: toBase64url(new Uint8Array(ct)) }
}

export async function openPiece(sessionSecret, { to, giver }, sealed) {
  try {
    const plain = await crypto.subtle.decrypt(
      {
        name: 'AES-GCM',
        iv: fromBase64url(sealed.iv),
        additionalData: enc.encode(`${to}:${giver}`),
      },
      await sessionKey(sessionSecret),
      fromBase64url(sealed.ct),
    )
    const piece = JSON.parse(dec.decode(plain))
    return validPiece(piece) ? piece : null
  } catch {
    return null
  }
}

// ---- "I moved to a new phone" ------------------------------------------------------------------

// 1:1: only the two friends hold the pair secret, so a proof made from it shows the new phone
// has your backup. Bound to both ids.
export const moveProof = (pairSecret, from, to) => derive('campfire/move/v1', pairSecret, from, to)

export async function checkMoveProof(pairSecret, from, to, proof) {
  return typeof proof === 'string' && proof === (await moveProof(pairSecret, from, to))
}

// Groups: every member holds the group secret, so it can't prove anything. Instead each member
// publishes, ahead of time, a commitment (a one-way fingerprint) per group; moving reveals the
// value behind it, which only your backup (its move secret) can produce. Per group and per id,
// so revealing it in one group reveals nothing anywhere else.
export const moveReveal = (moveSecret, groupId, userId) =>
  derive('campfire/move-reveal/v1', moveSecret, groupId, userId)

export async function commitOf(reveal) {
  const digest = await crypto.subtle.digest('SHA-256', fromBase64url(reveal))
  return toBase64url(new Uint8Array(digest))
}

export async function moveCommit(moveSecret, groupId, userId) {
  return commitOf(await moveReveal(moveSecret, groupId, userId))
}

export async function checkReveal(reveal, commit) {
  try {
    return KEY_B64_RE.test(reveal) && KEY_B64_RE.test(commit) && (await commitOf(reveal)) === commit
  } catch {
    return false
  }
}

export const newMoveSecret = () => randomBase64url(32)

// 1:1 too (2026-12-05): the pair secret is in every copy of your backup, old ones included, so a
// move proof from it alone can come from an old copy. Each friend also keeps a commitment to your
// current move secret (sent over your 1:1 link, `mv:c`), and a move must reveal what's behind
// it. Replacing the move secret (when you take someone off your recovery list) retires every
// older copy of the backup for moves, at each friend once they've heard the new commitment.
export const pairScope = (friendId) => `1:1:${friendId}`
export const validCommit = (c) => typeof c === 'string' && KEY_B64_RE.test(c)
export const cleanOldMoveSecrets = (list) =>
  Array.isArray(list)
    ? list.filter((x) => typeof x === 'string' && KEY_B64_RE.test(x)).slice(-MAX_OLD_MOVE_SECRETS)
    : []
