// Shamir's secret sharing over GF(2^8), byte by byte (the classic scheme, as in `ssss` and
// SLIP-0039's inner layer). Split a secret into n shares so that any k of them rebuild it and
// fewer than k reveal nothing about it. Used for social recovery (CAMPFIRE_V1.md 8b).
// PURE; unit-tested. Field: x^8 + x^4 + x^3 + x + 1 (0x11b, as AES), generator 3.

const EXP = new Uint8Array(510)
const LOG = new Uint8Array(256)
{
  let x = 1
  for (let i = 0; i < 255; i++) {
    EXP[i] = x
    LOG[x] = i
    // x * 3 = x * 2 ^ x, reduced by 0x11b
    x ^= (x << 1) ^ (x & 0x80 ? 0x11b : 0)
    x &= 0xff
  }
  for (let i = 255; i < 510; i++) EXP[i] = EXP[i - 255]
}

const mul = (a, b) => (a === 0 || b === 0 ? 0 : EXP[LOG[a] + LOG[b]])
const div = (a, b) => {
  if (b === 0) throw new Error('Division by zero')
  return a === 0 ? 0 : EXP[LOG[a] + 255 - LOG[b]]
}

// Shares are { x: 1..255, y: Uint8Array same length as the secret }.
export function split(secret, n, k) {
  if (!(secret instanceof Uint8Array) || secret.length === 0) throw new Error('Bad secret')
  if (!Number.isSafeInteger(k) || !Number.isSafeInteger(n) || k < 2 || n < k || n > 255) {
    throw new Error('Bad share counts')
  }
  // One random polynomial of degree k-1 per byte; its constant term is the secret byte.
  const coeffs = crypto.getRandomValues(new Uint8Array(secret.length * (k - 1)))
  const shares = []
  for (let x = 1; x <= n; x++) {
    const y = new Uint8Array(secret.length)
    for (let i = 0; i < secret.length; i++) {
      // Horner: ((c_{k-1} x + c_{k-2}) x + …) x + secret
      let acc = 0
      for (let j = k - 2; j >= 0; j--) acc = mul(acc, x) ^ coeffs[i * (k - 1) + j]
      y[i] = mul(acc, x) ^ secret[i]
    }
    shares.push({ x, y })
  }
  return shares
}

// Lagrange interpolation at 0. Needs at least k distinct shares (more is fine, all are used, so
// they must all belong to the same split). Fewer than k give a wrong answer, not an error:
// the caller checks the result (an AEAD that fails to open).
export function combine(shares) {
  if (!Array.isArray(shares) || shares.length === 0) throw new Error('No shares')
  const len = shares[0].y?.length
  const xs = new Set()
  for (const s of shares) {
    if (!Number.isSafeInteger(s.x) || s.x < 1 || s.x > 255 || xs.has(s.x)) {
      throw new Error('Bad share')
    }
    if (!(s.y instanceof Uint8Array) || s.y.length !== len) throw new Error('Bad share')
    xs.add(s.x)
  }
  const out = new Uint8Array(len)
  for (const [i, si] of shares.entries()) {
    // basis_i(0) = Π_{j≠i} x_j / (x_j - x_i); in GF(2^8), minus is xor.
    let basis = 1
    for (const [j, sj] of shares.entries()) {
      if (i !== j) basis = mul(basis, div(sj.x, sj.x ^ si.x))
    }
    for (let b = 0; b < len; b++) out[b] ^= mul(si.y[b], basis)
  }
  return out
}
