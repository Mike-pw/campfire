import { describe, expect, it } from 'vitest'
import { splitLinks } from '../src/links.js'

const hrefs = (text) =>
  splitLinks(text)
    .filter((p) => p.href)
    .map((p) => p.href)

describe('splitLinks', () => {
  it('keeps text exactly and finds http(s) links', () => {
    const text = 'Show at https://venue.example/shows?id=4 tonight, see http://x.org'
    const parts = splitLinks(text)
    expect(parts.map((p) => p.text).join('')).toBe(text)
    expect(hrefs(text)).toEqual(['https://venue.example/shows?id=4', 'http://x.org/'])
  })

  it('leaves sentence punctuation outside the link', () => {
    expect(hrefs('Look: https://a.example/b.')).toEqual(['https://a.example/b'])
    expect(hrefs('(see https://a.example/x)')).toEqual(['https://a.example/x'])
    expect(hrefs('https://en.wikipedia.org/wiki/Fire_(band)')).toEqual([
      'https://en.wikipedia.org/wiki/Fire_(band)',
    ])
  })

  it('never links other schemes or bare domains', () => {
    for (const bad of [
      'javascript:alert(1)',
      'data:text/html,hi',
      'file:///etc/passwd',
      'example.com',
      'ftp://x.org',
    ]) {
      expect(hrefs(bad)).toEqual([])
    }
  })

  it('refuses links hiding the real host behind a username', () => {
    expect(hrefs('https://mybank.com@evil.example/login')).toEqual([])
  })

  it("never links Campfire's own address (codes are for scanning in person)", () => {
    expect(hrefs('https://campfire.mknoel88.workers.dev/#pair=abc')).toEqual([])
    expect(hrefs('https://campfire.mknoel88.workers.dev./#pair=abc')).toEqual([])
    expect(hrefs('https://CAMPFIRE.mknoel88.workers.dev/')).toEqual([])
  })

  it('shows lookalike (IDN) hosts in their real encoded form', () => {
    const [link] = splitLinks('https://аpple.com/').filter((p) => p.href)
    expect(link.href).toMatch(/^https:\/\/xn--/)
    expect(link.text).toBe(link.href)
  })

  it('handles text without links', () => {
    expect(splitLinks('just words 🔥')).toEqual([{ text: 'just words 🔥' }])
    expect(splitLinks('')).toEqual([])
  })
})
