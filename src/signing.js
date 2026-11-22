// Post signatures (spec v4 D2): so a friend can carry your group posts to others without being
// able to forge or alter them. Each device has its own post key (ECDSA P-256): the private half
// is generated non-extractable and never leaves the browser; the public half is published in
// the author's group slot (Trystero-signed, so bound to their userId) and vouched for by
// members, like membership.
import { fromBase64url, toBase64url } from './crypto.js'

const ALG = { name: 'ECDSA', namedCurve: 'P-256' }
const SIG = { name: 'ECDSA', hash: 'SHA-256' }
const encoder = new TextEncoder()
export const POST_KEY_RE = /^[A-Za-z0-9_-]{87}$/ // 65-byte uncompressed P-256 point
export const SIG_RE = /^[A-Za-z0-9_-]{86}$/ // 64-byte r||s

export async function newPostKey() {
  const pair = await crypto.subtle.generateKey(ALG, false, ['sign', 'verify'])
  const pub = toBase64url(new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey)))
  return { privateKey: pair.privateKey, pub }
}

// Canonical JSON: object keys sorted at every level, so the same value always gives the same
// bytes. Used to sign kinds added after the original six (V1 compatibility rule C2).
export function canonical(value) {
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`
  if (value !== null && typeof value === 'object') {
    const keys = Object.keys(value).sort()
    return `{${keys.map((k) => `${JSON.stringify(k)}:${canonical(value[k])}`).join(',')}}`
  }
  return JSON.stringify(value)
}

// Exactly what gets signed. The original six kinds keep their own field lists (frozen); every
// other kind, including ones this version doesn't know, signs its whole body in canonical JSON,
// so any V1 phone can verify (and carry) posts of kinds invented later.
export function postBytes(groupId, userId, post) {
  const { id, kind, ts, body } = post
  let fields
  if (kind === 'topic') fields = [body.title, body.text]
  else if (kind === 'comment') fields = [body.on, body.text]
  else if (kind === 'seal') fields = [JSON.stringify([...body.members].sort())]
  else if (kind === 'dissolve') fields = []
  else if (kind === 'vaultdef')
    fields = [body.vault, JSON.stringify([...body.holders].sort()), body.iv, body.ct]
  else if (kind === 'vaultnote') fields = [body.vault, body.iv, body.ct]
  else fields = [canonical(body)]
  return encoder.encode(
    JSON.stringify(['campfire/post/v1', groupId, userId, id, kind, ts, ...fields]),
  )
}

export function votesBytes(groupId, userId, vt, votes) {
  const entries = Object.entries(votes).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
  return encoder.encode(JSON.stringify(['campfire/votes/v1', groupId, userId, vt, entries]))
}

export async function sign(privateKey, bytes) {
  return toBase64url(new Uint8Array(await crypto.subtle.sign(SIG, privateKey, bytes)))
}

const keyCache = new Map() // pub -> CryptoKey promise

export async function verify(pub, bytes, sig) {
  try {
    if (!POST_KEY_RE.test(pub) || !SIG_RE.test(sig)) return false
    if (!keyCache.has(pub)) {
      keyCache.set(pub, crypto.subtle.importKey('raw', fromBase64url(pub), ALG, false, ['verify']))
    }
    return await crypto.subtle.verify(SIG, await keyCache.get(pub), fromBase64url(sig), bytes)
  } catch {
    return false
  }
}
