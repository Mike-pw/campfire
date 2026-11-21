import { describe, expect, it } from 'vitest'
import { randomBase64url, toBase64url } from '../src/crypto.js'
import {
  combineShares,
  newVaultKey,
  openNote,
  openShare,
  sealNote,
  sealShare,
  splitKey,
} from '../src/safe.js'

const A = 'A'.repeat(22)
const B = 'B'.repeat(22)

describe('vault key splitting', () => {
  it('all shares together rebuild the key; any missing share does not', () => {
    const key = newVaultKey()
    const shares = splitKey(key, 4)
    expect(shares).toHaveLength(4)
    expect(toBase64url(combineShares(shares))).toBe(toBase64url(key))
    for (let i = 0; i < 4; i++) {
      const missing = shares.filter((_, j) => j !== i)
      expect(toBase64url(combineShares(missing))).not.toBe(toBase64url(key))
    }
  })

  it('shares are fresh every time (no share equals the key)', () => {
    const key = newVaultKey()
    const a = splitKey(key, 3)
    const b = splitKey(key, 3)
    expect(a).not.toEqual(b)
    expect(a).not.toContain(toBase64url(key))
  })

  it('one holder works too, and bad input is refused', () => {
    const key = newVaultKey()
    expect(toBase64url(combineShares(splitKey(key, 1)))).toBe(toBase64url(key))
    expect(() => splitKey(new Uint8Array(5), 2)).toThrow()
    expect(() => combineShares(['short'])).toThrow()
  })
})

describe('vault notes', () => {
  it('round-trip with the key; fail with a wrong key or in another vault', async () => {
    const key = newVaultKey()
    const note = await sealNote(key, 'vault0000001', 'Spare key is under the blue pot 🔑')
    expect(await openNote(key, 'vault0000001', note)).toBe('Spare key is under the blue pot 🔑')
    await expect(openNote(newVaultKey(), 'vault0000001', note)).rejects.toThrow()
    await expect(openNote(key, 'vault0000002', note)).rejects.toThrow()
  })

  it('refuses empty or too-long notes', async () => {
    await expect(sealNote(newVaultKey(), 'v', '  ')).rejects.toThrow('Empty note')
    await expect(sealNote(newVaultKey(), 'v', 'x'.repeat(601))).rejects.toThrow('Note too long')
  })
})

describe('opening session', () => {
  it('a share opens only with the same session, vault, opener and giver', async () => {
    const session = randomBase64url(32)
    const share = splitKey(newVaultKey(), 2)[0]
    const ctx = { vaultId: 'vault0000001', opener: A, giver: B }
    const sealed = await sealShare(session, { ...ctx, share })
    expect(await openShare(session, ctx, sealed)).toBe(share)
    await expect(openShare(randomBase64url(32), ctx, sealed)).rejects.toThrow()
    await expect(openShare(session, { ...ctx, giver: A }, sealed)).rejects.toThrow()
    await expect(openShare(session, { ...ctx, vaultId: 'vault0000002' }, sealed)).rejects.toThrow()
  })
})

describe('key check', () => {
  it('fits only with the right key', async () => {
    const { keyFits, makeCheck } = await import('../src/safe.js')
    const key = newVaultKey()
    const check = await makeCheck(key, 'vault0000001')
    expect(await keyFits(key, 'vault0000001', check)).toBe(true)
    expect(await keyFits(newVaultKey(), 'vault0000001', check)).toBe(false)
  })
})
