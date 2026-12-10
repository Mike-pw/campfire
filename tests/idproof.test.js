import { describe, expect, it } from 'vitest'
import { resolveUserIdentity } from '@trystero-p2p/core'
import { APP_ID } from '../src/config.js'
import { checkKeyProof, proveKey, validProof } from '../src/idproof.js'

const KEY = 'B'.repeat(87)
const OTHER = 'C'.repeat(87)

describe('post keys tied to an identity', () => {
  it('a proof checks for the owner and that key only', async () => {
    const me = await resolveUserIdentity(APP_ID)
    const proof = await proveKey(KEY)
    expect(validProof(proof)).toBe(true)
    expect(await checkKeyProof(me.userId, KEY, proof)).toBe(true)
    expect(await checkKeyProof(me.userId, OTHER, proof)).toBe(false)
    expect(await checkKeyProof('A'.repeat(22), KEY, proof)).toBe(false)
  })
  it('rejects junk', async () => {
    expect(await checkKeyProof('A'.repeat(22), KEY, null)).toBe(false)
    expect(await checkKeyProof('A'.repeat(22), KEY, { j: 'x', s: 'y' })).toBe(false)
    const me = await resolveUserIdentity(APP_ID)
    const proof = await proveKey(KEY)
    const bad = { ...proof, s: (proof.s[0] === 'A' ? 'B' : 'A') + proof.s.slice(1) }
    expect(await checkKeyProof(me.userId, KEY, bad)).toBe(false)
  })
})

describe('a member’s signed post key (pkey)', () => {
  const GID = 'g'.repeat(43)
  it('names my key only when my identity and that key both sign it', async () => {
    const { newPostKey, postBytes, sign } = await import('../src/signing.js')
    const { makePostKey } = await import('../src/kinds.js')
    const me = await resolveUserIdentity(APP_ID)
    const mine = await newPostKey()
    const post = makePostKey(mine.pub, await proveKey(mine.pub), Date.now())
    const signed = { ...post, sig: await sign(mine.privateKey, postBytes(GID, me.userId, post)) }
    const { keyFromPost } = await import('../src/idproof.js')
    expect(await keyFromPost(GID, me.userId, signed)).toBe(mine.pub)
    // Someone else's id: the identity proof doesn't match.
    expect(await keyFromPost(GID, 'A'.repeat(22), signed)).toBeNull()
    // A member makes up a key under my name: they can sign the post, not my identity proof.
    const fake = await newPostKey()
    const forged = makePostKey(fake.pub, await proveKey(mine.pub), Date.now())
    const forgedSigned = {
      ...forged,
      sig: await sign(fake.privateKey, postBytes(GID, me.userId, forged)),
    }
    expect(await keyFromPost(GID, me.userId, forgedSigned)).toBeNull()
  })
})
