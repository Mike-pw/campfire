import { describe, expect, it } from 'vitest'
import { newKeyPair, pairedSecret, resealedSecret } from '../src/pairkeys.js'
import { freshEpoch } from '../src/mailchain.js'

const CODE = 'q'.repeat(43)

describe('pair secrets only the two phones know', () => {
  it('both phones get the same secret, unlike the code', async () => {
    const [a, b] = await Promise.all([newKeyPair(), newKeyPair()])
    const sa = await pairedSecret({ mine: a, theirPub: b.pub, codeSecret: CODE })
    const sb = await pairedSecret({ mine: b, theirPub: a.pub, codeSecret: CODE })
    expect(sa).toBe(sb)
    expect(sa).not.toBe(CODE)
    expect(sa).toMatch(/^[A-Za-z0-9_-]{43}$/)
  })
  it('someone who saw the code but not a private key gets something else', async () => {
    const [a, b, eve] = await Promise.all([newKeyPair(), newKeyPair(), newKeyPair()])
    const real = await pairedSecret({ mine: a, theirPub: b.pub, codeSecret: CODE })
    const guess = await pairedSecret({ mine: eve, theirPub: b.pub, codeSecret: CODE })
    expect(guess).not.toBe(real)
  })
  it('rejects a malformed key', async () => {
    const a = await newKeyPair()
    await expect(pairedSecret({ mine: a, theirPub: 'x', codeSecret: CODE })).rejects.toThrow()
  })
  it('resealing: both sides of a fresh exchange get the same next secret', async () => {
    const [a, b] = await Promise.all([newKeyPair(), newKeyPair()])
    const common = { pairSecret: CODE }
    const ea = await freshEpoch({ mine: a, myDay: 10, theirPub: b.pub, theirDay: 10, ...common })
    const eb = await freshEpoch({ mine: b, myDay: 10, theirPub: a.pub, theirDay: 10, ...common })
    const na = await resealedSecret(ea, CODE)
    expect(na).toBe(await resealedSecret(eb, CODE))
    expect(na).not.toBe(CODE)
  })
})
