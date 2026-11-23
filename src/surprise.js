// "Surprise for…" (2026-11-22, CAMPFIRE_V1.md principle 8): a small hidden space inside a group,
// for one person: a party plan, a chip-in for their gift, claims on their wish list. Everyone else
// in the group can see and add to it; that person can't, until the day has passed, when any
// member's phone publishes the key and everything becomes visible to them too. Always labelled
// ("Surprise for Linda"): never a way to shut someone out.
//
// One key per (group, person). It's sealed for each other member's ballot key (ballot.js) and
// re-shared to newcomers by whoever holds it. Posts in the space are ordinary posts, encrypted
// with that key and wrapped in an outer `sealed` post. PURE except for WebCrypto; unit-tested.
import { derive, fromBase64url, randomBase64url, toBase64url } from './crypto.js'

const enc = new TextEncoder()
const dec = new TextDecoder()
export const MAX_SURPRISE_MEMBERS = 30

export const newSurpriseKey = () => ({ kid: randomBase64url(9), key: randomBase64url(32) })

const aesKey = (key) =>
  crypto.subtle.importKey('raw', fromBase64url(key), 'AES-GCM', false, ['encrypt', 'decrypt'])
const aad = (forId, kid) => enc.encode(`campfire/surprise/v1:${forId}:${kid}`)

// Seal one post ({ id, kind, ts, body }) into the space for `forId`.
export async function sealInner({ kid, key }, forId, inner) {
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const ct = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv, additionalData: aad(forId, kid) },
    await aesKey(key),
    enc.encode(JSON.stringify(inner)),
  )
  return { iv: toBase64url(iv), ct: toBase64url(new Uint8Array(ct)) }
}

export async function openInner({ kid, key }, forId, { iv, ct }) {
  try {
    const plain = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: fromBase64url(iv), additionalData: aad(forId, kid) },
      await aesKey(key),
      fromBase64url(ct),
    )
    const inner = JSON.parse(dec.decode(plain))
    const ok =
      inner &&
      typeof inner === 'object' &&
      /^[A-Za-z0-9_-]{12}$/.test(inner.id) &&
      typeof inner.kind === 'string' &&
      Number.isSafeInteger(inner.ts)
    return ok ? inner : null
  } catch {
    return null
  }
}

// One-per-person things inside the space (my claims, my pledge) replace each other: the outer
// post carries a tag only key holders can compute, so it reveals nothing to anyone else.
export async function replaceTag({ key }, singleId) {
  return (await derive('campfire/surprise-tag/v1', key, singleId)).slice(0, 16)
}
