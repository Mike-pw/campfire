// The campfire vault (2026-11-21): a group's safe that opens only when every key holder is
// together. PURE crypto helpers (WebCrypto), unit-tested.
//
// - The vault key K (32 random bytes) is split into one share per holder: n-1 random shares
//   and a last one so that XOR of all shares = K. Any n-1 shares reveal nothing about K.
// - Notes are AES-GCM encrypted with K. K exists only in the opener's memory while open.
// - Opening: the opener shows a living code with a fresh session secret; each holder scans it
//   in person and sends their share encrypted with a key derived from that secret.
import { derive, fromBase64url, randomBase64url, toBase64url } from './crypto.js'

const encoder = new TextEncoder()
const decoder = new TextDecoder()
export const MAX_NOTE = 600

export const newVaultKey = () => crypto.getRandomValues(new Uint8Array(32))
export const newVaultId = () => randomBase64url(9) // 12 chars

const xor = (a, b) => a.map((x, i) => x ^ b[i])

export function splitKey(key, n) {
  if (!(key instanceof Uint8Array) || key.length !== 32) throw new Error('Bad key')
  if (!Number.isSafeInteger(n) || n < 1) throw new Error('Bad share count')
  const shares = Array.from({ length: n - 1 }, () => crypto.getRandomValues(new Uint8Array(32)))
  shares.push(shares.reduce((acc, s) => xor(acc, s), key))
  return shares.map(toBase64url)
}

export function combineShares(shares) {
  const bytes = shares.map(fromBase64url)
  if (!bytes.length || bytes.some((b) => b.length !== 32)) throw new Error('Bad share')
  return bytes.slice(1).reduce((acc, s) => xor(acc, s), bytes[0])
}

const aesKey = (raw) =>
  crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt'])

async function seal(raw, plain, aad) {
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const ct = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv, additionalData: encoder.encode(aad) },
    await aesKey(raw),
    encoder.encode(plain),
  )
  return { iv: toBase64url(iv), ct: toBase64url(new Uint8Array(ct)) }
}

async function open(raw, { iv, ct }, aad) {
  const plain = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: fromBase64url(iv), additionalData: encoder.encode(aad) },
    await aesKey(raw),
    fromBase64url(ct),
  )
  return decoder.decode(plain)
}

// Notes: bound to their vault, so a note can't be moved into another vault.
export async function sealNote(key, vaultId, text) {
  const body = typeof text === 'string' ? text.trim() : ''
  if (!body) throw new Error('Empty note')
  if ([...body].length > MAX_NOTE) throw new Error('Note too long')
  return seal(key, body, `campfire/vault-note/v1:${vaultId}`)
}

export const openNote = (key, vaultId, note) => open(key, note, `campfire/vault-note/v1:${vaultId}`)

// A known phrase sealed with the key, published with the vault: when the pieces are combined,
// it tells at once whether they fit (even before any notes exist).
const CHECK = 'campfire vault check'
export const makeCheck = (key, vaultId) => sealNote(key, vaultId, CHECK)
export async function keyFits(key, vaultId, check) {
  try {
    return (await openNote(key, vaultId, check)) === CHECK
  } catch {
    return false
  }
}

// Opening session: a share travels encrypted under a key only people who scanned the opener's
// code can derive; bound to vault, opener and giver.
const sessionRaw = async (sessionSecret) =>
  fromBase64url(await derive('campfire/vault-session/v1', sessionSecret))

export async function sealShare(sessionSecret, { vaultId, opener, giver, share }) {
  return seal(await sessionRaw(sessionSecret), share, `${vaultId}:${opener}:${giver}`)
}

export async function openShare(sessionSecret, { vaultId, opener, giver }, sealed) {
  return open(await sessionRaw(sessionSecret), sealed, `${vaultId}:${opener}:${giver}`)
}
