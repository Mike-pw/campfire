// Moving to a new phone (docs/MOVING_PHONES.md): what your old phone hands over, and the proofs
// your new phone uses to tell friends and groups "I moved". PURE except for WebCrypto; unit-tested.
//
// A phone's identity key can never be exported, so a move can't carry "you" bit for bit. What it
// carries: your name, face, friends (ids, names, pair secrets, mailbox key chains), groups, the
// move secret, and your chats. The new phone has a new identity; it tells each friend "I moved"
// with proofs only those secrets can make, and those secrets never leave your phones.
import { derive, fromBase64url, randomBase64url, toBase64url } from './crypto.js'
import { USER_ID_RE } from './pairing.js'

const enc = new TextEncoder()
const dec = new TextDecoder()
const KEY_B64_RE = /^[A-Za-z0-9_-]{43}$/
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v)

// ---- What moves --------------------------------------------------------------------------------

// Groups travel whole (each is checked again by saveGroup on the new phone). `chains`: the
// friendships' mailbox key chains (mailchain.js), so carried copies keep working.
// `oldIds`: my ids on phones I moved from before (my messages from there stay mine).
// `kept`: libraries this phone keeps (`${channelId}|${listKey}` -> snapshot), so the new phone
// goes on keeping them.
export function makeBackup(
  { me, contacts, groups, moveSecret, chains = {}, oldIds = [], kept = {} },
  now,
) {
  return {
    v: 1,
    ts: now,
    me: { userId: me.userId, name: me.name, ...(me.face ? { face: me.face } : {}) },
    moveSecret,
    chains,
    oldIds,
    ...(Object.keys(kept).length ? { kept } : {}),
    contacts: contacts.map((c) => ({
      userId: c.userId,
      name: c.name,
      pairSecret: c.pairSecret,
      addedAt: c.addedAt,
      ...(c.via ? { via: c.via } : {}),
      ...(c.sealed ? { sealed: true } : {}),
      ...(c.next && !c.sealed ? { next: c.next } : {}),
    })),
    groups,
  }
}

// Shape check of an opened backup. Each contact and group is checked again when put in place.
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

// ---- Sealed for the code the new phone shows ---------------------------------------------------
// Everything travels sealed with the session secret of that code, so only the phone showing it
// can open it. `what`: 'backup' (the rest) or 'chats' (a part of your chats).

const aesKey = (raw) =>
  crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt'])
const moveKey = async (sessionSecret) =>
  aesKey(fromBase64url(await derive('campfire/move-handover/v1', sessionSecret)))
const label = (what) =>
  enc.encode(what === 'backup' ? 'campfire/move-handover/v1' : `campfire/move-${what}/v1`)

export async function sealMove(sessionSecret, what, value) {
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const ct = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv, additionalData: label(what) },
    await moveKey(sessionSecret),
    enc.encode(JSON.stringify(value)),
  )
  return { iv: toBase64url(iv), ct: toBase64url(new Uint8Array(ct)) }
}

export async function openMove(sessionSecret, what, sealed) {
  try {
    const plain = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: fromBase64url(sealed.iv), additionalData: label(what) },
      await moveKey(sessionSecret),
      fromBase64url(sealed.ct),
    )
    return JSON.parse(dec.decode(plain))
  } catch {
    return null
  }
}

export const sealHandover = (sessionSecret, backup) => sealMove(sessionSecret, 'backup', backup)
export async function openHandover(sessionSecret, sealed) {
  const backup = await openMove(sessionSecret, 'backup', sealed)
  return validBackup(backup) ? backup : null
}

// Chats in parts: [[channelId, [post]]] each, about `budget` characters of JSON at most (a post
// bigger than that goes alone).
export function chatParts(byChannel, budget = 200_000) {
  const parts = []
  let part = []
  let size = 0
  const flush = () => {
    if (part.length) parts.push(part)
    part = []
    size = 0
  }
  for (const [channelId, posts] of byChannel) {
    for (const post of posts) {
      const n = JSON.stringify(post).length + channelId.length
      if (size + n > budget) flush()
      const last = part.at(-1)
      if (last?.[0] === channelId) last[1].push(post)
      else part.push([channelId, [post]])
      size += n
    }
  }
  flush()
  return parts
}

export const validChatPart = (part) =>
  Array.isArray(part) &&
  part.every(
    (e) =>
      Array.isArray(e) &&
      e.length === 2 &&
      typeof e[0] === 'string' &&
      Array.isArray(e[1]) &&
      e[1].every(isObj),
  )

// ---- "I moved to a new phone" ------------------------------------------------------------------

// 1:1: only the two friends hold the pair secret, so a proof made from it shows the new phone got
// it from your old one. Bound to both ids.
export const moveProof = (pairSecret, from, to) => derive('campfire/move/v1', pairSecret, from, to)

export async function checkMoveProof(pairSecret, from, to, proof) {
  return typeof proof === 'string' && proof === (await moveProof(pairSecret, from, to))
}

// Groups: every member holds the group secret, so it can't prove anything. Instead each member
// publishes, ahead of time, a commitment (a one-way fingerprint) per group; moving reveals the
// value behind it, which only your move secret can produce. Per group and per id, so revealing
// it in one group reveals nothing anywhere else.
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

// 1:1 too: each friend also keeps a commitment to your current move secret (sent over your 1:1
// link, `mv:c`), and a move must reveal what's behind it. Test builds handed copies of the pair
// secrets to recovery friends; the move secret was replaced on update (docs/MOVING_PHONES.md),
// so those copies can't prove a move to any friend who has heard the new commitment.
export const pairScope = (friendId) => `1:1:${friendId}`
export const validCommit = (c) => typeof c === 'string' && KEY_B64_RE.test(c)
