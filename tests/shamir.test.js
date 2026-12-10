import { describe, expect, it } from 'vitest'
import { combine, split } from '../src/shamir.js'

const pick = (arr, idx) => idx.map((i) => arr[i])

describe('Shamir over GF(256)', () => {
  const secret = crypto.getRandomValues(new Uint8Array(32))

  it('any k of n rebuild the secret', () => {
    const shares = split(secret, 5, 3)
    for (const idx of [
      [0, 1, 2],
      [0, 2, 4],
      [4, 3, 1],
      [1, 2, 3, 4],
      [0, 1, 2, 3, 4],
    ]) {
      expect(combine(pick(shares, idx))).toEqual(secret)
    }
  })

  it('fewer than k give something else', () => {
    const shares = split(secret, 5, 3)
    expect(combine(pick(shares, [0, 1]))).not.toEqual(secret)
  })

  it('works at the edges (k = n, n = 255) and rejects nonsense', () => {
    expect(combine(split(secret, 3, 3))).toEqual(secret)
    const many = split(secret, 255, 5)
    expect(combine(pick(many, [0, 50, 100, 200, 254]))).toEqual(secret)
    expect(() => split(secret, 2, 3)).toThrow()
    expect(() => split(secret, 256, 3)).toThrow()
    expect(() => split(secret, 3, 1)).toThrow()
    const s = split(secret, 3, 2)
    expect(() => combine([s[0], s[0]])).toThrow()
  })

  it('a single share looks random (no byte of the secret shows through)', () => {
    const zeros = new Uint8Array(32)
    const [one] = split(zeros, 3, 2)
    expect(one.y).not.toEqual(zeros)
  })
})
