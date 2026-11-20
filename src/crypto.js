// Small crypto helpers. Everything goes through WebCrypto; nothing here invents crypto.

const B64URL_RE = /^[A-Za-z0-9_-]*$/

export function toBase64url(bytes) {
  let bin = ''
  for (const b of bytes) bin += String.fromCharCode(b)
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

// Strict: unpadded base64url only. Throws on anything else (never echoes the input).
export function fromBase64url(str) {
  if (typeof str !== 'string' || !B64URL_RE.test(str) || str.length % 4 === 1) {
    throw new Error('Invalid base64url')
  }
  const bin = atob(str.replace(/-/g, '+').replace(/_/g, '/'))
  return Uint8Array.from(bin, (c) => c.charCodeAt(0))
}

export function randomBase64url(byteLength) {
  return toBase64url(crypto.getRandomValues(new Uint8Array(byteLength)))
}

// HKDF-SHA-256. ikm = secret bytes, salt = empty,
// info = UTF-8 of JSON.stringify([label, ...parts]).
// JSON array encoding makes the input unambiguous: ('a','bc') and ('ab','c') differ.
// Labels are versioned ('campfire/<purpose>/v1') so a future scheme can't collide with this one.
// Returns 32 bytes as base64url. Same inputs → same output on every device.
export async function derive(label, secretB64url, ...parts) {
  if (typeof label !== 'string' || label === '') throw new Error('derive: label required')
  for (const p of parts) {
    if (typeof p !== 'string') throw new Error('derive: parts must be strings')
  }
  const ikm = fromBase64url(secretB64url)
  if (ikm.length < 16) throw new Error('derive: secret too short')
  const key = await crypto.subtle.importKey('raw', ikm, 'HKDF', false, ['deriveBits'])
  const info = new TextEncoder().encode(JSON.stringify([label, ...parts]))
  const bits = await crypto.subtle.deriveBits(
    { name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(0), info },
    key,
    256,
  )
  return toBase64url(new Uint8Array(bits))
}
