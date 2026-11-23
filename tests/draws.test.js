import { describe, expect, it } from 'vitest'
import { drawOrder, matchNames, newCommit, revealMatches } from '../src/draws.js'

const id = (c) => c.padEnd(22, 'x')

describe('draw a winner (commit, then reveal)', () => {
  it('a reveal matches only its own commitment', async () => {
    const a = await newCommit()
    const b = await newCommit()
    expect(await revealMatches(a.r, a.c)).toBe(true)
    expect(await revealMatches(b.r, a.c)).toBe(false)
    expect(await revealMatches('nope', a.c)).toBe(false)
  })

  it('the same reveals give the same order on every phone, whatever order they arrive in', async () => {
    const reveals = await Promise.all(
      ['ana', 'ben', 'cal'].map(async (n) => [id(n), (await newCommit()).r]),
    )
    const opts = ['Ana', 'Ben', 'Cal', 'Dee']
    const one = await drawOrder(opts, reveals)
    const two = await drawOrder(opts, [...reveals].reverse())
    expect(one).toEqual(two)
    expect([...one].sort()).toEqual([...opts].sort())
  })

  it('one changed reveal changes the result (nobody can predict it alone)', async () => {
    const opts = Array.from({ length: 20 }, (_, i) => `option ${i}`)
    const base = [[id('a'), (await newCommit()).r]]
    const a = await drawOrder(opts, base)
    const b = await drawOrder(opts, [...base, [id('b'), (await newCommit()).r]])
    expect(a).not.toEqual(b)
  })

  it('is roughly fair', async () => {
    const counts = { A: 0, B: 0, C: 0 }
    for (let i = 0; i < 600; i++) {
      const [winner] = await drawOrder(['A', 'B', 'C'], [[id('x'), (await newCommit()).r]])
      counts[winner]++
    }
    for (const n of Object.values(counts)) expect(n).toBeGreaterThan(140)
  })
})

describe('draw names (Secret Santa)', () => {
  const people = ['ana', 'ben', 'cal', 'dee', 'eve'].map(id)

  it('everyone gives once and receives once, never to themselves', () => {
    for (let i = 0; i < 50; i++) {
      const m = matchNames(people)
      expect([...m.keys()].sort()).toEqual([...people].sort())
      expect([...m.values()].sort()).toEqual([...people].sort())
      for (const [g, r] of m) expect(g).not.toBe(r)
    }
  })

  it('keeps couples apart, both ways', () => {
    const apart = [[id('ana'), id('ben')]]
    for (let i = 0; i < 50; i++) {
      const m = matchNames(people, apart)
      expect(m.get(id('ana'))).not.toBe(id('ben'))
      expect(m.get(id('ben'))).not.toBe(id('ana'))
    }
  })

  it('says so when no match is possible', () => {
    expect(matchNames([id('ana')])).toBeNull()
    expect(matchNames([id('ana'), id('ben')], [[id('ana'), id('ben')]])).toBeNull()
  })
})
