import { describe, expect, it } from 'vitest'
import { RELAYS } from '../src/config.js'
import { buildCsp, buildHeaders } from '../src/csp.js'

describe('relay list', () => {
  it('has at least 4 unique wss:// relays', () => {
    expect(RELAYS.length).toBeGreaterThanOrEqual(4)
    expect(new Set(RELAYS).size).toBe(RELAYS.length)
    for (const url of RELAYS) expect(url.startsWith('wss://')).toBe(true)
  })
})

describe('buildCsp', () => {
  const csp = buildCsp(RELAYS)

  it('allows exactly self + the configured relays in connect-src', () => {
    const connect = csp.split('; ').find((d) => d.startsWith('connect-src'))
    expect(connect).toBe(`connect-src 'self' ${RELAYS.join(' ')}`)
  })

  it('has no wildcard or scheme-only sources', () => {
    expect(csp).not.toMatch(/\*/)
    expect(csp).not.toMatch(/(^|\s)(wss|https|http):(\s|;|$)/)
    expect(csp).not.toMatch(/unsafe-/)
  })

  it('locks down scripts, styles, objects, base and forms', () => {
    for (const d of [
      "default-src 'self'",
      "script-src 'self'",
      "style-src 'self'",
      "object-src 'none'",
      "base-uri 'none'",
      "form-action 'none'",
    ]) {
      expect(csp).toContain(d)
    }
  })

  it("adds frame-ancestors 'none' only to the header version", () => {
    expect(csp).not.toContain('frame-ancestors')
    expect(buildCsp(RELAYS, { header: true })).toContain("frame-ancestors 'none'")
  })

  it('rejects relay URLs that would widen the policy', () => {
    const ok = RELAYS.slice(0, 3)
    for (const bad of [
      'wss:',
      'wss://*.example.com',
      'https://relay.example.com',
      'wss://a.b/path',
      "wss://x.y 'unsafe-inline'",
    ]) {
      expect(() => buildCsp([...ok, bad])).toThrow()
    }
  })

  it('rejects fewer than 4 relays', () => {
    expect(() => buildCsp(RELAYS.slice(0, 3))).toThrow()
  })
})

describe('buildHeaders', () => {
  const headers = buildHeaders(RELAYS)

  it('applies to all routes with every required header', () => {
    expect(headers.startsWith('/*\n')).toBe(true)
    expect(headers).toContain(`Content-Security-Policy: ${buildCsp(RELAYS, { header: true })}`)
    expect(headers).toContain('X-Content-Type-Options: nosniff')
    expect(headers).toContain('Referrer-Policy: no-referrer')
    expect(headers).toContain(
      'Permissions-Policy: camera=(self), microphone=(), geolocation=(), interest-cohort=()',
    )
    expect(headers).toContain('Cross-Origin-Opener-Policy: same-origin')
  })
})
