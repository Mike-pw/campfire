import { createHash } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { fingerprint } from '../src/fingerprint.js'
import { WORDS } from '../src/wordlist.js'

function editDistance(a, b) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i])
  for (let j = 1; j <= b.length; j++) d[0][j] = j
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      d[i][j] = Math.min(
        d[i - 1][j] + 1,
        d[i][j - 1] + 1,
        d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1),
      )
    }
  }
  return d[a.length][b.length]
}

describe('wordlist', () => {
  it('has exactly 256 distinct lowercase words of 3-6 letters', () => {
    expect(WORDS).toHaveLength(256)
    expect(new Set(WORDS).size).toBe(256)
    for (const w of WORDS) expect(w).toMatch(/^[a-z]{3,6}$/)
  })

  it('has no near-duplicates (every pair differs by at least 2 edits)', () => {
    const near = []
    for (let i = 0; i < WORDS.length; i++) {
      for (let j = i + 1; j < WORDS.length; j++) {
        if (editDistance(WORDS[i], WORDS[j]) < 2) near.push(`${WORDS[i]}/${WORDS[j]}`)
      }
    }
    expect(near).toEqual([])
  })

  it('is frozen and pinned (changing it would change every fingerprint)', () => {
    expect(Object.isFrozen(WORDS)).toBe(true)
    expect([WORDS[0], WORDS[127], WORDS[255]]).toEqual(['acorn', 'honey', 'zinnia'])
  })
})

describe('fingerprint', () => {
  it('matches an independent SHA-256 computation', async () => {
    for (const id of ['abc', 'user-123', 'éè✓ unicode', 'x'.repeat(200)]) {
      const d = createHash('sha256').update(id, 'utf8').digest()
      const expected = [d[0], d[1], d[2]].map((b) => WORDS[b]).join('-')
      expect(await fingerprint(id)).toBe(expected)
    }
  })

  it('is stable for a fixed userId (test vector)', async () => {
    // SHA-256('abc') starts ba 78 16 -> bytes 186, 120, 22
    expect(await fingerprint('abc')).toBe('orchid-hammer-beaver')
  })

  it('returns three words joined by dashes', async () => {
    expect(await fingerprint('someone')).toMatch(/^[a-z]{3,6}-[a-z]{3,6}-[a-z]{3,6}$/)
  })

  it('differs for different userIds (overwhelmingly)', async () => {
    expect(await fingerprint('alice')).not.toBe(await fingerprint('bob'))
  })

  it('rejects empty input', async () => {
    await expect(fingerprint('')).rejects.toThrow()
  })
})
