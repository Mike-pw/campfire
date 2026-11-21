import { describe, expect, it } from 'vitest'
import {
  MAX_CARRY_PER_AUTHOR,
  inventory,
  learnKeys,
  missingFor,
  validGive,
  validInventory,
} from '../src/carry.js'

const [A, B, C, X] = ['A', 'B', 'C', 'X'].map((c) => c.repeat(22))
const SIG = 's'.repeat(86)
const KEY = (c) => c.repeat(87)
let n = 0
const post = (userId, over = {}) => ({
  userId,
  id: `p${String(n++).padStart(11, '0')}`,
  kind: 'topic',
  ts: 1000 + n,
  body: { title: 't', text: '' },
  sig: SIG,
  ...over,
})
const seenOf = (...ps) => new Map(ps.map((p) => [`${p.userId}:${p.id}`, p]))
const opts = { members: [A, B, C], keepFrom: 0 }

describe('inventory', () => {
  it('lists signed member posts per author, newest first, capped', () => {
    const many = Array.from({ length: MAX_CARRY_PER_AUTHOR + 5 }, () => post(A))
    const unsigned = post(B, { sig: undefined })
    const outsider = post(X)
    const inv = inventory(seenOf(...many, unsigned, outsider), new Map(), opts)
    expect(inv.p[A]).toHaveLength(MAX_CARRY_PER_AUTHOR)
    expect(inv.p[A][0]).toBe(many.at(-1).id)
    expect(inv.p[B]).toBeUndefined()
    expect(inv.p[X]).toBeUndefined()
    expect(validInventory(inv)).toBe(true)
  })

  it('respects retention', () => {
    const old = post(A, { ts: 5 })
    expect(inventory(seenOf(old), new Map(), { ...opts, keepFrom: 10 }).p).toEqual({})
  })
})

describe('missingFor', () => {
  it("sends only what they lack, never their own posts back, with votes they're missing", () => {
    const a1 = post(A)
    const a2 = post(A)
    const b1 = post(B)
    const seen = seenOf(a1, a2, b1)
    const voteMeta = new Map([
      [A, { votes: { x: 1 }, vt: 50, vsig: SIG }],
      [B, { votes: {}, vt: 10, vsig: SIG }],
    ])
    const their = { p: { [A]: [a1.id] }, v: { [A]: 40 } }
    const give = missingFor(their, B, seen, voteMeta, opts)
    expect(give.p.map((p) => p.id)).toEqual([a2.id])
    expect(give.p[0]).toMatchObject({ a: A, sig: SIG })
    expect(give.v.map((v) => v.a)).toEqual([A])
    expect(validGive(give)).toBe(true)
  })

  it('nothing to send when they have everything', () => {
    const a1 = post(A)
    const give = missingFor({ p: { [A]: [a1.id] }, v: {} }, B, seenOf(a1), new Map(), opts)
    expect(give).toEqual({ p: [], v: [] })
  })
})

describe('shape checks', () => {
  it('rejects malformed inventories and gives', () => {
    expect(validInventory(null)).toBe(false)
    expect(validInventory({ p: { short: [] }, v: {} })).toBe(false)
    expect(validInventory({ p: { [A]: ['bad id'] }, v: {} })).toBe(false)
    expect(validGive({ p: [{ a: A, sig: 'short' }], v: [] })).toBe(false)
    expect(validGive({ p: [], v: [{ a: A, vt: 'x', votes: {}, vsig: SIG }] })).toBe(false)
  })
})

describe('learnKeys', () => {
  it("an author's own slot sets their key; members vouch only for unknown members", () => {
    let { keys } = learnKeys({}, A, { [A]: KEY('a'), [B]: KEY('b') }, [A, B])
    expect(keys).toEqual({ [A]: KEY('a'), [B]: KEY('b') })
    ;({ keys } = learnKeys(keys, C, { [B]: KEY('z') }, [A, B, C])) // can't override B
    expect(keys[B]).toBe(KEY('b'))
    ;({ keys } = learnKeys(keys, B, { [B]: KEY('n') }, [A, B])) // B's own slot wins
    expect(keys[B]).toBe(KEY('n'))
  })

  it("non-members can't vouch for anyone", () => {
    const { keys, changed } = learnKeys({}, X, { [A]: KEY('a') }, [A, B])
    expect(keys[A]).toBeUndefined()
    expect(changed).toBe(false)
  })
})
