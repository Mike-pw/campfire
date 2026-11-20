import { hkdfSync } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { derive, fromBase64url, randomBase64url, toBase64url } from '../src/crypto.js'

// Secret = bytes 0..31. Expected values computed with Node's own HKDF (node:crypto),
// an implementation independent of the WebCrypto path the app uses.
const SECRET = 'AAECAwQFBgcICQoLDA0ODxAREhMUFRYXGBkaGxwdHh8'

describe('derive — fixed test vectors', () => {
  it.each([
    [['campfire/pair-room/v1'], 'EXUJSqMkd_-IMrRLzUJAXQe0XY9rA-cEObkx83ylEVQ'],
    [['campfire/pair-pw/v1'], 'UM2nghI52D9lSnGitQptRbB9RDYSUwS2BJrYZKvV8r4'],
    [['campfire/chat-room/v1', 'userA', 'userB'], 'NAK671gwYNpa6Od92OkIu48VVhn7LXQvwauJGeyOaQQ'],
    [['test/v1', 'a', 'bc'], 'RVD4425hLwDny4TLIvv3-LMw-6hgJJJBo5KVokscHX0'],
    [['test/v1', 'ab', 'c'], '4LCjo556aK3bXQLanMd3IThsAAOihKvD-UsoEixjGjE'],
  ])('%j', async ([label, ...parts], expected) => {
    expect(await derive(label, SECRET, ...parts)).toBe(expected)
  })
})

describe('derive — properties', () => {
  it('is deterministic', async () => {
    const k = randomBase64url(32)
    expect(await derive('x/v1', k, 'p')).toBe(await derive('x/v1', k, 'p'))
  })

  it('separates labels', async () => {
    const k = randomBase64url(32)
    expect(await derive('campfire/chat-room/v1', k)).not.toBe(
      await derive('campfire/chat-pw/v1', k),
    )
  })

  it("is unambiguous: ('a','bc') ≠ ('ab','c')", async () => {
    const k = randomBase64url(32)
    expect(await derive('t/v1', k, 'a', 'bc')).not.toBe(await derive('t/v1', k, 'ab', 'c'))
  })

  it('depends on the secret', async () => {
    expect(await derive('t/v1', randomBase64url(32))).not.toBe(
      await derive('t/v1', randomBase64url(32)),
    )
  })

  it('returns 32 bytes base64url', async () => {
    const out = await derive('t/v1', randomBase64url(32))
    expect(out).toMatch(/^[A-Za-z0-9_-]{43}$/)
    expect(fromBase64url(out)).toHaveLength(32)
  })

  it('matches node:crypto HKDF for random inputs', async () => {
    for (let i = 0; i < 20; i++) {
      const k = randomBase64url(32)
      const parts = [randomBase64url(5), randomBase64url(9)]
      const info = Buffer.from(JSON.stringify(['r/v1', ...parts]), 'utf8')
      const ref = Buffer.from(
        hkdfSync('sha256', fromBase64url(k), Buffer.alloc(0), info, 32),
      ).toString('base64url')
      expect(await derive('r/v1', k, ...parts)).toBe(ref)
    }
  })

  it('rejects bad input without echoing it', async () => {
    const secretLike = 'not+base64/url=='
    await expect(derive('t/v1', secretLike)).rejects.toThrow(/^Invalid base64url$/)
    await expect(derive('t/v1', randomBase64url(8))).rejects.toThrow('too short')
    await expect(derive('', randomBase64url(32))).rejects.toThrow()
    await expect(derive('t/v1', randomBase64url(32), 42)).rejects.toThrow()
  })
})

describe('base64url', () => {
  it('round-trips arbitrary bytes', () => {
    for (let n = 0; n < 40; n++) {
      const bytes = crypto.getRandomValues(new Uint8Array(n))
      expect(fromBase64url(toBase64url(bytes))).toEqual(bytes)
    }
  })

  it('produces no padding or + /', () => {
    expect(toBase64url(new Uint8Array([251, 255, 191]))).toBe('-_-_')
    expect(toBase64url(new Uint8Array([1]))).toBe('AQ')
  })

  it('rejects non-base64url', () => {
    for (const bad of ['a+b', 'a/b', 'ab==', 'a', ' ab', null]) {
      expect(() => fromBase64url(bad)).toThrow()
    }
  })
})
