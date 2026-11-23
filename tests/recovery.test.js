import { describe, expect, it } from 'vitest'
import { randomBase64url } from '../src/crypto.js'
import {
  backupFingerprint,
  checkMoveProof,
  checkReveal,
  makeBackup,
  moveCommit,
  moveProof,
  moveReveal,
  newGeneration,
  newMoveSecret,
  openHandover,
  openPiece,
  openPieces,
  sealHandover,
  sealPiece,
  thresholdFor,
  validPiece,
} from '../src/recovery.js'
import { combine, split } from '../src/shamir.js'

const NOW = 1_800_000_000_000
const id = (c) => c.repeat(22)
const ME = id('M')
const friends = ['A', 'B', 'C', 'D', 'E'].map(id)

const backup = makeBackup(
  {
    me: { userId: ME, name: 'Mike', face: { emoji: '🔥', color: 2 } },
    moveSecret: newMoveSecret(),
    contacts: friends.map((userId, i) => ({
      userId,
      name: `Friend ${i}`,
      pairSecret: randomBase64url(32),
      addedAt: NOW - i,
    })),
    groups: [
      {
        id: 'g'.repeat(16),
        name: 'Hikers',
        secret: randomBase64url(32),
        createdBy: ME,
        members: [ME, friends[0]],
        names: { [friends[0]]: 'Friend 0' },
        keys: { [ME]: 'k'.repeat(87) },
        type: 'open',
        addedAt: NOW,
      },
    ],
  },
  NOW,
)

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

describe('recovery thresholds', () => {
  it('both of 2, otherwise any 3 (at most 3, however big the circle); never with 1', () => {
    expect([0, 1].map(thresholdFor)).toEqual([null, null])
    expect([2, 3, 9, 10, 20, 21, 150].map(thresholdFor)).toEqual([2, 3, 3, 3, 3, 3, 3])
  })
})

describe('backups held by friends', () => {
  it('any 3 of 5 friends restore it; 2 cannot; nothing readable in a piece', async () => {
    const gen = await newGeneration(backup, friends, NOW)
    expect(gen.k).toBe(3)
    const pieces = friends.map((f) => gen.pieces.get(f))
    expect(pieces.every(validPiece)).toBe(true)
    expect(JSON.stringify(pieces)).not.toContain('Hikers')
    expect(JSON.stringify(pieces)).not.toContain(backup.contacts[0].pairSecret)
    const opened = await openPieces(pick(pieces, [4, 0, 2]))
    expect(opened).toEqual(backup)
    expect(await openPieces(pick(pieces, [0, 1]))).toBeNull()
  })

  it('leaves out members’ post keys', async () => {
    expect(backup.groups[0].keys).toBeUndefined()
  })

  it('a bad or mismatched piece does not open it, and does not crash', async () => {
    const gen = await newGeneration(backup, friends, NOW)
    const [a, b, c] = friends.map((f) => gen.pieces.get(f))
    const forged = { ...c, y: randomBase64url(32) }
    expect(await openPieces([a, b, forged])).toBeNull()
    expect(await openPieces([a, b, { ...c, ct: 'AAAA' }])).toBeNull()
    expect(await openPieces([a, b, c, null, { junk: 1 }])).toEqual(backup)
  })

  it('opens the newest generation that has enough pieces', async () => {
    const old = await newGeneration(backup, friends, NOW)
    const newer = { ...backup, ts: NOW + 1000, me: { ...backup.me, name: 'Mike N' } }
    const gen = await newGeneration(newer, friends, NOW + 1000)
    const mixed = [
      ...friends.map((f) => old.pieces.get(f)),
      ...pick(friends, [0, 1]).map((f) => gen.pieces.get(f)),
    ]
    expect((await openPieces(mixed)).me.name).toBe('Mike')
    mixed.push(gen.pieces.get(friends[4]))
    expect((await openPieces(mixed)).me.name).toBe('Mike N')
  })

  it('needs at least 2 friends; with 2, both are needed', async () => {
    await expect(newGeneration(backup, friends.slice(0, 1), NOW)).rejects.toThrow()
    const gen = await newGeneration(backup, friends.slice(0, 2), NOW)
    const [a, b] = friends.slice(0, 2).map((f) => gen.pieces.get(f))
    expect(await openPieces([a])).toBeNull()
    expect(await openPieces([a, b])).toEqual(backup)
  })

  it('a new backup is handed out when friends or groups change, not for names of others', () => {
    const fp = backupFingerprint(backup)
    const renamedFriend = {
      ...backup,
      contacts: backup.contacts.map((c, i) => (i ? c : { ...c, name: 'Al' })),
    }
    expect(backupFingerprint(renamedFriend)).toBe(fp)
    expect(backupFingerprint({ ...backup, contacts: backup.contacts.slice(1) })).not.toBe(fp)
    expect(backupFingerprint({ ...backup, groups: [] })).not.toBe(fp)
  })
})

describe('handing things over in person', () => {
  it('a piece sealed for the new phone opens only there, from that giver', async () => {
    const gen = await newGeneration(backup, friends, NOW)
    const session = randomBase64url(32)
    const NEW = id('N')
    const piece = gen.pieces.get(friends[0])
    const sealed = await sealPiece(session, { to: NEW, giver: friends[0] }, piece)
    expect(await openPiece(session, { to: NEW, giver: friends[0] }, sealed)).toEqual(piece)
    expect(await openPiece(session, { to: NEW, giver: friends[1] }, sealed)).toBeNull()
    expect(await openPiece(randomBase64url(32), { to: NEW, giver: friends[0] }, sealed)).toBeNull()
  })

  it('moving phones: the old phone hands the backup to the one that scanned', async () => {
    const session = randomBase64url(32)
    const sealed = await sealHandover(session, backup)
    expect(await openHandover(session, sealed)).toEqual(backup)
    expect(await openHandover(randomBase64url(32), sealed)).toBeNull()
  })
})

describe('telling friends "I moved"', () => {
  const NEW = id('N')

  it('1:1: only someone with the pair secret can prove the move', async () => {
    const pair = randomBase64url(32)
    const proof = await moveProof(pair, ME, NEW)
    expect(await checkMoveProof(pair, ME, NEW, proof)).toBe(true)
    expect(await checkMoveProof(pair, ME, id('X'), proof)).toBe(false)
    expect(await checkMoveProof(randomBase64url(32), ME, NEW, proof)).toBe(false)
  })

  it('groups: the reveal matches the commitment published before, and only it', async () => {
    const secret = newMoveSecret()
    const gid = 'g'.repeat(16)
    const commit = await moveCommit(secret, gid, ME)
    const reveal = await moveReveal(secret, gid, ME)
    expect(await checkReveal(reveal, commit)).toBe(true)
    expect(await checkReveal(await moveReveal(secret, 'h'.repeat(16), ME), commit)).toBe(false)
    expect(await checkReveal(randomBase64url(32), commit)).toBe(false)
    expect(await checkReveal('nonsense', commit)).toBe(false)
    // After the move, the new id has a fresh commitment (the old reveal can't be reused).
    expect(await moveCommit(secret, gid, NEW)).not.toBe(commit)
  })
})
