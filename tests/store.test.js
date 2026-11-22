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

describe('read marks', () => {
  const mem = new Map()
  globalThis.localStorage = {
    getItem: (k) => (mem.has(k) ? mem.get(k) : null),
    setItem: (k, v) => mem.set(k, String(v)),
  }

  it('only moves forward and keeps timestamps, not text', async () => {
    const { getReadMarks, markRead, forgetReadMark } = await import('../src/store.js')
    markRead('direct:a', 100)
    markRead('direct:a', 50) // older: ignored
    markRead('direct:b', 7)
    expect(getReadMarks()).toEqual({ 'direct:a': 100, 'direct:b': 7 })
    markRead('direct:a', 'x') // not a timestamp: ignored
    forgetReadMark('direct:b')
    expect(getReadMarks()).toEqual({ 'direct:a': 100 })
  })

  it('survives garbage in storage', async () => {
    const { getReadMarks } = await import('../src/store.js')
    mem.set('campfire.read.v1', '[1,2]')
    expect(getReadMarks()).toEqual({})
    mem.set('campfire.read.v1', '{bad')
    expect(getReadMarks()).toEqual({})
  })
})

describe('retention and forget cutoffs', () => {
  it('defaults to 7 days and only accepts 1 / 7 / 30', async () => {
    const { getRetentionDays, getRetentionMs, setRetentionDays } = await import('../src/store.js')
    localStorage.setItem('campfire.retention.v1', '')
    expect(getRetentionDays()).toBe(7)
    setRetentionDays(30)
    expect(getRetentionMs()).toBe(30 * 24 * 60 * 60 * 1000)
    expect(() => setRetentionDays(365)).toThrow()
    localStorage.setItem('campfire.retention.v1', '999')
    expect(getRetentionDays()).toBe(7)
  })

  it('a global forget covers every conversation', async () => {
    const { forgetCutoff, setForgetCutoff } = await import('../src/store.js')
    setForgetCutoff('direct:x', 10)
    expect(forgetCutoff('direct:x')).toBe(10)
    expect(forgetCutoff('direct:y')).toBe(0)
    setForgetCutoff('*', 20)
    expect(forgetCutoff('direct:x')).toBe(20)
    expect(forgetCutoff('direct:y')).toBe(20)
  })
})

describe('delivered marks', () => {
  it('only move forward', async () => {
    const mem = new Map()
    globalThis.localStorage = {
      getItem: (k) => mem.get(k) ?? null,
      setItem: (k, v) => mem.set(k, String(v)),
      removeItem: (k) => mem.delete(k),
    }
    const { getDelivered, markDelivered } = await import('../src/store.js')
    expect(getDelivered('direct:a')).toBe(0)
    expect(markDelivered('direct:a', 50)).toBe(true)
    expect(markDelivered('direct:a', 40)).toBe(false)
    expect(markDelivered('direct:a', 'x')).toBe(false)
    expect(getDelivered('direct:a')).toBe(50)
    expect(getDelivered('direct:b')).toBe(0)
    delete globalThis.localStorage
  })
})
