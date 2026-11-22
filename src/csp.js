// Builds the Content-Security-Policy and Cloudflare Pages `_headers` from the relay list.
// Used only at build time (vite.config.js). Dev mode has no CSP because Vite injects styles via JS.

// Only bare wss:// origins: no paths, no wildcards. Also the rule for relays friends share (D6).
export const RELAY_RE = /^wss:\/\/[a-z0-9-]+(\.[a-z0-9-]+)+(:\d{1,5})?$/

export function buildCsp(relays, { header = false } = {}) {
  if (!Array.isArray(relays) || relays.length < 4) throw new Error('Need at least 4 relays')
  for (const url of relays) {
    if (!RELAY_RE.test(url)) throw new Error(`Invalid relay URL: ${url}`)
  }
  const directives = [
    "default-src 'self'",
    "script-src 'self'",
    "style-src 'self'",
    "img-src 'self' data:",
    // WebRTC and STUN traffic are NOT governed by connect-src; this only limits fetch/WebSocket.
    // Any secure websocket (V1 decision Q2): friends share relays that work (D6), so the list
    // isn't fixed at build time. Messages are end-to-end encrypted either way.
    "connect-src 'self' wss:",
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'none'",
  ]
  // frame-ancestors is ignored in a <meta> CSP, so it only goes in the real header.
  if (header) directives.push("frame-ancestors 'none'")
  return directives.join('; ')
}

export function buildHeaders(relays) {
  return [
    '/*',
    `  Content-Security-Policy: ${buildCsp(relays, { header: true })}`,
    '  X-Content-Type-Options: nosniff',
    '  Referrer-Policy: no-referrer',
    '  Permissions-Policy: camera=(self), microphone=(), geolocation=(), interest-cohort=()',
    '  Cross-Origin-Opener-Policy: same-origin',
    '',
    // The Android app download: always a file download with the right type.
    '/campfire.apk',
    '  Content-Type: application/vnd.android.package-archive',
    '  Content-Disposition: attachment; filename="Campfire.apk"',
    '',
  ].join('\n')
}
