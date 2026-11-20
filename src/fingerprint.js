import { WORDS } from './wordlist.js'

// userId -> 'word-word-word' for comparing identities aloud, in person.
// SHA-256(UTF-8 userId), first 3 bytes, one word per byte.
// NOTE: 24 bits. Fine for friends comparing words face to face (an attacker would have to
// match a specific friend's words within the 10-minute pairing window); it is NOT a full
// safety number. A longer fingerprint can come later.
export async function fingerprint(userId) {
  if (typeof userId !== 'string' || userId === '') throw new Error('fingerprint: userId required')
  const digest = new Uint8Array(
    await crypto.subtle.digest('SHA-256', new TextEncoder().encode(userId)),
  )
  return [digest[0], digest[1], digest[2]].map((b) => WORDS[b]).join('-')
}
