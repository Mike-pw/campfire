// Secret ballots (CAMPFIRE_V1.md 5.5): linkable ring signatures (LSAG, Liu–Wei–Wong 2004, the
// scheme Monero has used since 2014) over ristretto255 (RFC 9496, a prime-order group made for
// exactly this kind of protocol). PURE: no DOM, no network, unit-tested.
//
// A ballot proves "signed by one of the poll's ring of members" without saying which. Its key
// image I = x·Hp(poll, P) is the same for every ballot one member casts in ONE poll (so only one
// counts: the highest `n`, which lets you change your vote), but differs between polls, so your
// votes in different polls can't be linked to each other.
import { ristretto255, ristretto255_hasher as H } from '@noble/curves/ed25519.js'
import { sha256 } from '@noble/hashes/sha2.js'
import { fromBase64url, toBase64url } from './crypto.js'
import { canonical } from './signing.js'

const Point = ristretto255.Point
const Fn = Point.Fn
const G = Point.BASE
const enc = new TextEncoder()
const DST_IMAGE = 'campfire/ballot/v1/key-image'
const DST_CHALLENGE = 'campfire/ballot/v1/challenge'
export const KEY_RE = /^[A-Za-z0-9_-]{43}$/ // 32 bytes, base64url

const concat = (...parts) => {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0))
  let at = 0
  for (const p of parts) {
    out.set(p, at)
    at += p.length
  }
  return out
}

function randomScalar() {
  // 64 random bytes reduced mod the group order: bias is negligible (< 2^-250).
  const bytes = crypto.getRandomValues(new Uint8Array(64))
  let x = 0n
  for (const b of bytes) x = (x << 8n) | BigInt(b)
  const s = Fn.create(x)
  return s === 0n ? randomScalar() : s
}

const scalarBytes = (s) => Fn.toBytes(s)
const scalarFrom = (bytes) => {
  const s = Fn.fromBytes(bytes)
  if (s === 0n) throw new Error('Bad scalar')
  return s
}
const pointFrom = (b64) => Point.fromBytes(fromBase64url(b64))
const imageBase = (pollRef, pub) =>
  H.hashToCurve(concat(enc.encode(pollRef), enc.encode('|'), fromBase64url(pub)), {
    DST: DST_IMAGE,
  })

// A member's ballot key: the secret stays on this device; the public half is shared ('bkey').
export function newBallotKey() {
  const x = randomScalar()
  return { secret: toBase64url(scalarBytes(x)), pub: toBase64url(G.multiply(x).toBytes()) }
}

export const validBallotKey = (pub) => {
  if (typeof pub !== 'string' || !KEY_RE.test(pub)) return false
  try {
    return !pointFrom(pub).is0()
  } catch {
    return false
  }
}

// What a ballot commits to: the poll, the choice, the version, and the whole ring.
const messageOf = (pollRef, choice, n, ring) =>
  sha256(enc.encode(canonical({ poll: pollRef, choice, n, ring })))

const challenge = (m, image, L, R) =>
  H.hashToScalar(concat(m, image.toBytes(), L.toBytes(), R.toBytes()), { DST: DST_CHALLENGE })

// Sign `choice` (array of option keys) for a poll as one member of `ring` (array of bkey pubs).
// Returns { poll, choice, n, ki, c, s } — everything is base64url, no member is named.
export function castBallot({ pollRef, ring, choice, n = 1, secret }) {
  const x = scalarFrom(fromBase64url(secret))
  const mine = toBase64url(G.multiply(x).toBytes())
  const index = ring.indexOf(mine)
  if (index < 0) throw new Error('Not in this poll')
  const points = ring.map(pointFrom)
  const bases = ring.map((pub) => imageBase(pollRef, pub))
  const image = bases[index].multiply(x)
  const m = messageOf(pollRef, choice, n, ring)
  const size = ring.length
  const c = new Array(size)
  const s = new Array(size)
  const alpha = randomScalar()
  c[(index + 1) % size] = challenge(m, image, G.multiply(alpha), bases[index].multiply(alpha))
  for (let k = 1; k < size; k++) {
    const i = (index + k) % size
    s[i] = randomScalar()
    const L = G.multiply(s[i]).add(points[i].multiplyUnsafe(c[i]))
    const R = bases[i].multiply(s[i]).add(image.multiplyUnsafe(c[i]))
    c[(i + 1) % size] = challenge(m, image, L, R)
  }
  s[index] = Fn.sub(alpha, Fn.mul(c[index], x))
  return {
    poll: pollRef,
    choice,
    n,
    ki: toBase64url(image.toBytes()),
    c: toBase64url(scalarBytes(c[0])),
    s: s.map((v) => toBase64url(scalarBytes(v))),
  }
}

// True if the ballot was signed by some member of `ring` for this poll (and nothing in it was
// changed). Never says which member.
export function verifyBallot(ballot, ring) {
  try {
    const { poll, choice, n, ki, c, s } = ballot
    if (!Array.isArray(ring) || ring.length < 1 || !Array.isArray(s) || s.length !== ring.length)
      return false
    if (!Number.isSafeInteger(n) || n < 1 || !Array.isArray(choice)) return false
    const image = pointFrom(ki)
    if (image.is0()) return false
    const m = messageOf(poll, choice, n, ring)
    const c0 = Fn.fromBytes(fromBase64url(c))
    let ci = c0
    for (let i = 0; i < ring.length; i++) {
      const si = Fn.fromBytes(fromBase64url(s[i]))
      const P = pointFrom(ring[i])
      // Public data only: the zero-safe (non-constant-time) multiply is fine here.
      const L = G.multiplyUnsafe(si).add(P.multiplyUnsafe(ci))
      const R = imageBase(poll, ring[i]).multiplyUnsafe(si).add(image.multiplyUnsafe(ci))
      ci = challenge(m, image, L, R)
    }
    return ci === c0
  } catch {
    return false
  }
}

// Count verified ballots: one per key image (the highest `n` wins). Returns
// { counts: Map optionKey -> votes, voters } — never who voted for what.
export function tally(ballots, ring, { options, multi }) {
  const best = new Map()
  for (const b of ballots) {
    if (!verifyBallot(b, ring)) continue
    const prev = best.get(b.ki)
    if (!prev || b.n > prev.n) best.set(b.ki, b)
  }
  const counts = new Map(options.map((o) => [o, 0]))
  let voters = 0
  for (const b of best.values()) {
    const picks = [...new Set(b.choice)].filter((o) => counts.has(o))
    if (!picks.length || (!multi && picks.length !== 1)) continue
    voters++
    for (const o of picks) counts.set(o, counts.get(o) + 1)
  }
  return { counts, voters }
}

// ---- Sealing a ballot for its holder (two-hop delivery, 5.5) --------------------------------
// The voter seals the ballot so only the chosen holder can open it (ECDH on ristretto255 with a
// fresh key, then AES-GCM), and hands it to a relay member who can't read it.

async function sealKey(sharedPoint, ephBytes) {
  const raw = sha256(concat(enc.encode('campfire/ballot/v1/seal'), ephBytes, sharedPoint.toBytes()))
  return crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt'])
}

export async function sealFor(holderPub, ballot) {
  const r = randomScalar()
  const eph = G.multiply(r).toBytes()
  const key = await sealKey(pointFrom(holderPub).multiply(r), eph)
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const ct = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    key,
    enc.encode(JSON.stringify(ballot)),
  )
  return { e: toBase64url(eph), iv: toBase64url(iv), ct: toBase64url(new Uint8Array(ct)) }
}

export async function openSealed(secret, { e, iv, ct }) {
  const x = scalarFrom(fromBase64url(secret))
  const key = await sealKey(pointFrom(e).multiply(x), fromBase64url(e))
  const plain = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: fromBase64url(iv) },
    key,
    fromBase64url(ct),
  )
  return JSON.parse(new TextDecoder().decode(plain))
}

// A secret only two members can work out (Diffie-Hellman on their ballot keys): mine times
// theirs. Used for a private link between two members who met in person (groups over friend
// links, CAMPFIRE_V1.md 8b), so only they ever meet in its room. Returns 32 bytes, base64url.
export function linkSecret(mySecret, theirPub) {
  const shared = pointFrom(theirPub)
    .multiply(scalarFrom(fromBase64url(mySecret)))
    .toBytes()
  return toBase64url(
    sha256(new Uint8Array([...new TextEncoder().encode('campfire/link/v1'), ...shared])),
  )
}
