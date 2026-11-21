import { describe, expect, it } from 'vitest'
import { summarize } from '../src/uptime.js'

const MIN = 60 * 1000
const NOW = 1_800_000_000_000

describe('uptime summary', () => {
  it('counts gaps as frozen time', () => {
    // 60 minutes span, entries only in the first 30: alive ~50%
    const log = Array.from({ length: 30 }, (_, i) => ({
      t: NOW - 60 * MIN + i * MIN,
      fg: 0,
      r: 3,
      h: 1,
    }))
    const s = summarize(log, NOW, 8)
    expect(s.minutes).toBe(60)
    expect(s.alive).toBe(50)
    expect(s.reachable).toBe(50)
    expect(s.background).toBe(30)
  })

  it('a fully alive hour is 100%', () => {
    const log = Array.from({ length: 61 }, (_, i) => ({
      t: NOW - 60 * MIN + i * MIN,
      fg: 1,
      r: 0,
      h: 0,
    }))
    const s = summarize(log, NOW, 8)
    expect(s.alive).toBe(100)
    expect(s.signaling).toBe(0)
  })

  it('nothing logged → null', () => {
    expect(summarize([], NOW)).toBeNull()
  })
})
