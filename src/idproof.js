// Tying a group post key to a person (docs/WHO_CAN_READ.md, "Groups").
//
// Each phone signs group posts with its own post key (signing.js). Members who aren't linked to
// you learn that key from other members' records, so a member could otherwise hand out a key of
// their own under your name and post as you. Here your phone's identity key (the one your userId
// is made from, kept by Trystero and never exportable) signs your post key once; anyone can check
// that signature against your userId, so a key can only ever be vouched for with your consent.
import { getVerifiedPubKeyRecord, resolveUserIdentity, verifyWithP256 } from '@trystero-p2p/core'
import { APP_ID } from './config.js'
import { fromBase64url, toBase64url } from './crypto.js'
import { postBytes, verify } from './signing.js'

const enc = new TextEncoder()
const COMPACT_RE = /^[A-Za-z0-9_-]{43}\.[A-Za-z0-9_-]{43}$/
const SIG64_RE = /^[A-Za-z0-9_-]{86}$/ // 64 bytes

const statement = (postKey) => enc.encode(`campfire/post-key/v1:${postKey}`)

// { j: my identity public key ("x.y"), s: signature over my post key }
export async function proveKey(postKey) {
  const id = await resolveUserIdentity(APP_ID)
  const sig = new Uint8Array(await id.sign(statement(postKey)))
  return { j: `${id.signPubJwk.x}.${id.signPubJwk.y}`, s: toBase64url(sig) }
}

export const validProof = (p) =>
  p !== null &&
  typeof p === 'object' &&
  typeof p.j === 'string' &&
  COMPACT_RE.test(p.j) &&
  typeof p.s === 'string' &&
  SIG64_RE.test(p.s)

// Does `proof` show that `userId` chose `postKey`?
export async function checkKeyProof(userId, postKey, proof) {
  if (!validProof(proof) || typeof postKey !== 'string') return false
  try {
    const rec = await getVerifiedPubKeyRecord(proof.j)
    if (!rec || rec.userId !== userId) return false
    return Boolean(await verifyWithP256(fromBase64url(proof.s), statement(postKey), proof.j))
  } catch {
    return false
  }
}

// A member's `pkey` post (kinds.js): the key it names, if their identity key vouches for it and
// the post itself is signed with it. Null otherwise.
export async function keyFromPost(gid, author, post) {
  const b = post?.body
  if (post?.kind !== 'pkey' || typeof b?.k !== 'string' || typeof post.sig !== 'string') return null
  if (!(await verify(b.k, postBytes(gid, author, post), post.sig).catch(() => false))) return null
  return (await checkKeyProof(author, b.k, b)) ? b.k : null
}
