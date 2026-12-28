// A pair secret only the two phones know (docs/WHO_CAN_READ.md, "Friends").
//
// The QR code's secret is seen by anyone who sees the screen (or a photo of it), and an
// introduction's secret is made by the friend who introduces. So neither is kept as the
// friendship's secret: the two phones mix in an ECDH exchange of their own, over a link where
// each already knows the other's identity (the words you compared, or the introducer's say-so,
// which Trystero checks on every connection). PURE except for WebCrypto; unit-tested.
import { derive, fromBase64url, toBase64url } from './crypto.js'
import { newKeyPair } from './mailchain.js'

export const PUB_RE = /^[A-Za-z0-9_-]{87}$/ // raw P-256 public key, 65 bytes

export { newKeyPair }

async function sharedBits(mine, theirPub) {
  const theirs = await crypto.subtle.importKey(
    'raw',
    fromBase64url(theirPub),
    { name: 'ECDH', namedCurve: 'P-256' },
    false,
    [],
  )
  const bits = await crypto.subtle.deriveBits({ name: 'ECDH', public: theirs }, mine.priv, 256)
  return toBase64url(new Uint8Array(bits))
}

// Pairing: both phones put a one-time public key in their hello; both get the same secret.
export async function pairedSecret({ mine, theirPub, codeSecret }) {
  if (!PUB_RE.test(theirPub ?? '')) throw new Error('Bad key')
  const pubs = [mine.pub, theirPub].sort()
  return derive('campfire/pair-dh/v1', await sharedBits(mine, theirPub), codeSecret, ...pubs)
}

// An older friendship (or an introduction): the next secret, from a fresh key chain our phones
// just made together (mailchain.js freshEpoch: its first key comes from an ECDH exchange).
export const resealedSecret = (epoch, pairSecret) =>
  derive('campfire/pair-reseal/v1', epoch.k, String(epoch.start), pairSecret)
