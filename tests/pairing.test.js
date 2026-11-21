import { describe, expect, it } from 'vitest'
import { PAIR_TTL_MS } from '../src/config.js'
import { randomBase64url } from '../src/crypto.js'
import {
  createPending,
  isPendingUsable,
  joinLink,
  pairLink,
  parsePairCode,
  takePairFragment,
} from '../src/pairing.js'

const USER = 'aJuAvQNrbRN7xYz0123456' // 22 base62 chars
const SECRET = randomBase64url(32)

describe('pairLink / parsePairCode', () => {
  it('round-trips a full link', () => {
    const link = pairLink('https://campfire.example', USER, SECRET)
    expect(link).toBe(`https://campfire.example/#pair=${USER}.${SECRET}`)
    expect(parsePairCode(link)).toEqual({ type: 'pair', inviterId: USER, pairSecret: SECRET })
  })

  it('tells a group ceremony link apart from a friend link', () => {
    const link = joinLink('https://campfire.example', USER, SECRET)
    expect(link).toBe(`https://campfire.example/#join=${USER}.${SECRET}`)
    expect(parsePairCode(link)).toEqual({ type: 'join', inviterId: USER, pairSecret: SECRET })
    expect(() => parsePairCode(`#other=${USER}.${SECRET}`)).toThrow()
  })

  it('accepts #pair=… and pair=… (paste fallback), with surrounding whitespace', () => {
    expect(parsePairCode(`  #pair=${USER}.${SECRET}\n`).pairSecret).toBe(SECRET)
    expect(parsePairCode(`pair=${USER}.${SECRET}`).inviterId).toBe(USER)
  })

  it('rejects malformed codes', () => {
    const bad = [
      '',
      'hello',
      `pair=${USER}`,
      `pair=${USER}.`,
      `pair=${USER}.${SECRET.slice(1)}`, // secret too short
      `pair=${USER}.${SECRET}x`, // secret too long
      `pair=${USER.slice(1)}.${SECRET}`, // userId too short
      `pair=${USER.slice(0, 21)}_.${SECRET}`, // userId not base62
      `pair=${USER}.${SECRET.slice(0, 42)}+`, // not base64url
      `https://x/?pair=${USER}.${SECRET}`, // query string, not fragment
      `pair=${USER}.${SECRET}&k=1`,
      null,
      42,
    ]
    for (const code of bad) expect(() => parsePairCode(code), String(code)).toThrow()
  })

  it('a link with the secret removed cannot be parsed', () => {
    expect(() => parsePairCode(`https://campfire.example/#pair=${USER}.`)).toThrow()
  })

  it('never echoes the secret in errors', () => {
    const almost = `pair=${USER}.${SECRET}!`
    try {
      parsePairCode(almost)
      throw new Error('should have thrown')
    } catch (err) {
      expect(err.message).toBe('Invalid pairing code')
      expect(err.message).not.toContain(SECRET)
    }
  })
})

describe('pending pairing', () => {
  it('creates a fresh 32-byte secret each time', () => {
    const a = createPending(0)
    const b = createPending(0)
    expect(a.pairSecret).toMatch(/^[A-Za-z0-9_-]{43}$/)
    expect(a.pairSecret).not.toBe(b.pairSecret)
  })

  it('expires after PAIR_TTL_MS', () => {
    const p = createPending(1000)
    expect(isPendingUsable(p, 1000 + PAIR_TTL_MS - 1)).toBe(true)
    expect(isPendingUsable(p, 1000 + PAIR_TTL_MS)).toBe(false)
  })

  it('is one-time use', () => {
    const p = createPending(0)
    p.used = true
    expect(isPendingUsable(p, 1)).toBe(false)
    expect(isPendingUsable(null, 1)).toBe(false)
  })
})

describe('takePairFragment', () => {
  it('returns the code and strips it from the URL immediately', () => {
    const calls = []
    const loc = { hash: `#pair=${USER}.${SECRET}`, pathname: '/' }
    const hist = { replaceState: (...args) => calls.push(args) }
    expect(takePairFragment(loc, hist)).toBe(`#pair=${USER}.${SECRET}`)
    expect(calls).toEqual([[null, '', '/']])
  })

  it('ignores other fragments and leaves the URL alone', () => {
    const calls = []
    const hist = { replaceState: (...args) => calls.push(args) }
    expect(takePairFragment({ hash: '', pathname: '/' }, hist)).toBeNull()
    expect(takePairFragment({ hash: '#about', pathname: '/' }, hist)).toBeNull()
    expect(calls).toEqual([])
  })
})
