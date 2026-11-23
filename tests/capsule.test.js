import { describe, expect, it } from 'vitest'
import { capsuleThreshold, openCapsule, sealCapsule } from '../src/capsule.js'

const CID = 'cccccccccccc'

describe('time capsules', () => {
  it('needs 2 pieces in small groups, 3 from 5 members', () => {
    expect([1, 2, 3, 4, 5, 30].map(capsuleThreshold)).toEqual([1, 2, 2, 2, 3, 3])
  })

  it('opens with enough released pieces, not before; nothing readable until then', async () => {
    const sealed = await sealCapsule(CID, 'Ten years ago today we started the band.', 5)
    expect(JSON.stringify(sealed)).not.toContain('band')
    expect(sealed.k).toBe(3)
    expect(await openCapsule(CID, sealed, sealed.pieces.slice(0, 2))).toBeNull()
    expect(
      await openCapsule(CID, sealed, [sealed.pieces[4], sealed.pieces[1], sealed.pieces[2]]),
    ).toBe('Ten years ago today we started the band.')
  })

  it('a capsule for one person opens with their piece; wrong id or pieces fail', async () => {
    const one = await sealCapsule(CID, 'Hi future me', 1)
    expect(await openCapsule(CID, one, one.pieces)).toBe('Hi future me')
    expect(await openCapsule('dddddddddddd', one, one.pieces)).toBeNull()
    const other = await sealCapsule(CID, 'x', 3)
    const mine = await sealCapsule(CID, 'y', 3)
    expect(await openCapsule(CID, mine, other.pieces)).toBeNull()
  })

  it('refuses empty or too-long messages', async () => {
    await expect(sealCapsule(CID, '  ', 3)).rejects.toThrow()
    await expect(sealCapsule(CID, 'x'.repeat(4001), 3)).rejects.toThrow()
  })
})
