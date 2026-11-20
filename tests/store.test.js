import { describe, expect, it } from 'vitest'
import { normalizeName } from '../src/store.js'

describe('normalizeName', () => {
  it('trims and accepts 1-32 characters', () => {
    expect(normalizeName('  Sam  ')).toBe('Sam')
    expect(normalizeName('x'.repeat(32))).toBe('x'.repeat(32))
  })

  it('rejects empty, whitespace-only, too long and non-strings', () => {
    for (const bad of ['', '   ', 'x'.repeat(33), null, undefined, 42]) {
      expect(normalizeName(bad)).toBeNull()
    }
  })

  it('counts emoji as single characters', () => {
    expect(normalizeName('🔥'.repeat(32))).toBe('🔥'.repeat(32))
    expect(normalizeName('🔥'.repeat(33))).toBeNull()
  })

  it('strips control characters and bidi overrides', () => {
    expect(normalizeName('Sam‮evil')).toBe('Samevil')
    expect(normalizeName('A\u0000B\nC')).toBe('ABC')
    expect(normalizeName('⁦⁩')).toBeNull()
  })

  it('keeps RTL text', () => {
    expect(normalizeName('سامي')).toBe('سامي')
  })
})
