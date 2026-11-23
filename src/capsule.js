// Time capsules (2026-11-23): a message a group seals now and opens on a date ("letters for our
// 10-year reunion"). PURE except for WebCrypto; unit-tested.
//
// The message is encrypted with a random key. The key is split (Shamir, shamir.js) into one
// piece per member, each sealed for that member's ballot key. After the date, every member's
// phone publishes its piece; once enough are out, everyone can read it. Opening early would take
// several members cheating together: no single phone, not even the one that made it, can.
import { fromBase64url, toBase64url } from './crypto.js'
import { combine, split } from './shamir.js'

const enc = new TextEncoder()
const dec = new TextDecoder()
export const MAX_CAPSULE_TEXT = 4000

// How many pieces it takes to open: 2 for small groups, 3 from 5 members up.
export const capsuleThreshold = (n) => (n <= 4 ? Math.min(2, n) : 3)

const aesKey = (raw) =>
  crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt'])
const aad = (cid) => enc.encode(`campfire/capsule/v1:${cid}`)

// Seal `text` for `n` members: { iv, ct, k, pieces: [{ x, y }] } (pieces in member order).
export async function sealCapsule(cid, text, n) {
  const body = typeof text === 'string' ? text.trim() : ''
  if (!body) throw new Error('Empty')
  if ([...body].length > MAX_CAPSULE_TEXT) throw new Error('Too long')
  const k = capsuleThreshold(n)
  if (n < 1) throw new Error('Nobody to hold it')
  const key = crypto.getRandomValues(new Uint8Array(32))
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const ct = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv, additionalData: aad(cid) },
    await aesKey(key),
    enc.encode(body),
  )
  // One member alone (k = 1): the piece is the key itself.
  const pieces =
    k === 1
      ? [{ x: 1, y: toBase64url(key) }]
      : split(key, n, k).map((s) => ({ x: s.x, y: toBase64url(s.y) }))
  key.fill(0)
  return { iv: toBase64url(iv), ct: toBase64url(new Uint8Array(ct)), k, pieces }
}

// Open with released pieces [{ x, y }]; null if not enough yet (or they don't fit).
export async function openCapsule(cid, { iv, ct, k }, pieces) {
  const uniq = [...new Map(pieces.map((p) => [p.x, p])).values()]
  if (uniq.length < k) return null
  let key
  try {
    key =
      k === 1
        ? fromBase64url(uniq[0].y)
        : combine(uniq.slice(0, k).map((p) => ({ x: p.x, y: fromBase64url(p.y) })))
    const plain = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: fromBase64url(iv), additionalData: aad(cid) },
      await aesKey(key),
      fromBase64url(ct),
    )
    return dec.decode(plain)
  } catch {
    return null
  } finally {
    key?.fill(0)
  }
}
