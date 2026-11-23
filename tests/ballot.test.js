import { describe, expect, it } from 'vitest'
import { castBallot, newBallotKey, tally, validBallotKey, verifyBallot } from '../src/ballot.js'

const POLL = `${'A'.repeat(22)}:pollpollpoll`
const keys = Array.from({ length: 4 }, () => newBallotKey())
const ring = keys.map((k) => k.pub)

describe('secret ballots (LSAG over ristretto255)', () => {
  it('a member can vote; the ballot verifies but names nobody', () => {
    const b = castBallot({ pollRef: POLL, ring, choice: ['fri'], secret: keys[2].secret })
    expect(verifyBallot(b, ring)).toBe(true)
    expect(JSON.stringify(b)).not.toContain(keys[2].pub)
    expect(b.s.length).toBe(ring.length)
  })

  it('non-members cannot vote; tampering breaks the signature', () => {
    const outsider = newBallotKey()
    expect(() =>
      castBallot({ pollRef: POLL, ring, choice: ['fri'], secret: outsider.secret }),
    ).toThrow()
    const b = castBallot({ pollRef: POLL, ring, choice: ['fri'], secret: keys[0].secret })
    expect(verifyBallot({ ...b, choice: ['sat'] }, ring)).toBe(false)
    expect(verifyBallot({ ...b, n: 2 }, ring)).toBe(false)
    expect(verifyBallot({ ...b, poll: `${'B'.repeat(22)}:pollpollpoll` }, ring)).toBe(false)
    expect(verifyBallot(b, [...ring].reverse())).toBe(false) // the ring is part of the message
    expect(verifyBallot(b, ring.slice(1))).toBe(false)
  })

  it('one person, one vote: same key image in a poll; the newest version counts', () => {
    const b1 = castBallot({ pollRef: POLL, ring, choice: ['fri'], n: 1, secret: keys[1].secret })
    const b2 = castBallot({ pollRef: POLL, ring, choice: ['sat'], n: 2, secret: keys[1].secret })
    const other = castBallot({ pollRef: POLL, ring, choice: ['fri'], secret: keys[3].secret })
    expect(b1.ki).toBe(b2.ki)
    expect(other.ki).not.toBe(b1.ki)
    const { counts, voters } = tally([b1, b2, other, other], ring, {
      options: ['fri', 'sat'],
      multi: false,
    })
    expect(voters).toBe(2)
    expect(Object.fromEntries(counts)).toEqual({ fri: 1, sat: 1 })
  })

  it("votes in different polls can't be linked", () => {
    const a = castBallot({ pollRef: POLL, ring, choice: ['x'], secret: keys[0].secret })
    const b = castBallot({
      pollRef: `${'A'.repeat(22)}:otherpoll123`,
      ring,
      choice: ['x'],
      secret: keys[0].secret,
    })
    expect(a.ki).not.toBe(b.ki)
  })

  it('single choice polls ignore multi-picks; unknown options are ignored', () => {
    const multi = castBallot({
      pollRef: POLL,
      ring,
      choice: ['fri', 'sat'],
      secret: keys[0].secret,
    })
    expect(tally([multi], ring, { options: ['fri', 'sat'], multi: false }).voters).toBe(0)
    expect(
      Object.fromEntries(tally([multi], ring, { options: ['fri', 'sat'], multi: true }).counts),
    ).toEqual({ fri: 1, sat: 1 })
    const odd = castBallot({ pollRef: POLL, ring, choice: ['nope'], secret: keys[1].secret })
    expect(tally([odd], ring, { options: ['fri'], multi: false }).voters).toBe(0)
  })

  it('validates public keys and rejects junk', () => {
    expect(validBallotKey(ring[0])).toBe(true)
    expect(validBallotKey('x'.repeat(43))).toBe(false)
    expect(verifyBallot({ junk: true }, ring)).toBe(false)
  })

  it('a 150-member ballot fits the 8 KB budget', () => {
    const big = Array.from({ length: 149 }, () => newBallotKey().pub)
    const me = newBallotKey()
    const r = [...big, me.pub]
    const b = castBallot({ pollRef: POLL, ring: r, choice: ['a'], secret: me.secret })
    expect(new TextEncoder().encode(JSON.stringify(b)).length).toBeLessThan(8192)
    expect(verifyBallot(b, r)).toBe(true)
  }, 30_000)
})

describe('sealed delivery', async () => {
  const { sealFor, openSealed } = await import('../src/ballot.js')
  it('only the holder can open a sealed ballot', async () => {
    const b = castBallot({ pollRef: POLL, ring, choice: ['fri'], secret: keys[0].secret })
    const sealed = await sealFor(keys[1].pub, b)
    expect(JSON.stringify(sealed)).not.toContain('fri')
    expect(await openSealed(keys[1].secret, sealed)).toEqual(b)
    await expect(openSealed(keys[2].secret, sealed)).rejects.toThrow()
  })
})

describe('pairwise link secrets', async () => {
  const { linkSecret, newBallotKey } = await import('../src/ballot.js')
  it('both members work out the same secret; nobody else does', () => {
    const a = newBallotKey()
    const b = newBallotKey()
    const c = newBallotKey()
    expect(linkSecret(a.secret, b.pub)).toBe(linkSecret(b.secret, a.pub))
    expect(linkSecret(a.secret, c.pub)).not.toBe(linkSecret(a.secret, b.pub))
    expect(linkSecret(c.secret, b.pub)).not.toBe(linkSecret(a.secret, b.pub))
    expect(linkSecret(a.secret, b.pub)).toMatch(/^[A-Za-z0-9_-]{43}$/)
  })
})
