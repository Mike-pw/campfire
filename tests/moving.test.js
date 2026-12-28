import { describe, expect, it } from 'vitest'
import { randomBase64url } from '../src/crypto.js'
import {
  chatParts,
  checkMoveProof,
  checkReveal,
  makeBackup,
  moveCommit,
  moveProof,
  moveReveal,
  newMoveSecret,
  openMove,
  validBackup,
  openHandover,
  sealMove,
  sealHandover,
  validChatPart,
} from '../src/moving.js'

const NOW = 1_800_000_000_000
const id = (c) => c.repeat(22)
const ME = id('M')
const friends = ['A', 'B', 'C'].map(id)

const backup = makeBackup(
  {
    me: { userId: ME, name: 'Mike', face: { emoji: '🔥', color: 2 } },
    moveSecret: newMoveSecret(),
    chains: { [friends[0]]: { epochs: [] } },
    contacts: friends.map((userId, i) => ({
      userId,
      name: `Friend ${i}`,
      pairSecret: randomBase64url(32),
      addedAt: NOW - i,
      extra: 'not copied',
    })),
    groups: [
      {
        id: 'g'.repeat(16),
        name: 'Hikers',
        secret: randomBase64url(32),
        createdBy: ME,
        members: [ME, friends[0]],
        names: { [friends[0]]: 'Friend 0' },
        type: 'open',
        addedAt: NOW,
      },
    ],
  },
  NOW,
)

describe('handing everything over to a new phone', () => {
  it('libraries this phone keeps go along (and nothing when there are none)', () => {
    expect(backup.kept).toBeUndefined()
    const snap = { title: 'Welding', lines: [[ME, 'abcdefghijkl', 'tack jig', NOW]], gone: [] }
    const id = `group:${'g'.repeat(16)}|${ME}:abcdefghijkl`
    const withKept = makeBackup({ ...backup, contacts: [], kept: { [id]: snap } }, NOW)
    expect(withKept.kept).toEqual({ [id]: snap })
    expect(validBackup(withKept)).toBe(true)
  })

  it('only the phone showing the code can open it', async () => {
    const session = randomBase64url(32)
    const sealed = await sealHandover(session, backup)
    expect(await openHandover(session, sealed)).toEqual(backup)
    expect(await openHandover(randomBase64url(32), sealed)).toBeNull()
    expect(await openHandover(session, { iv: sealed.iv, ct: 'AAAA' })).toBeNull()
  })

  it('carries chains and whole groups, only the needed contact fields', () => {
    expect(backup.chains[friends[0]]).toEqual({ epochs: [] })
    expect(backup.groups[0].names).toEqual({ [friends[0]]: 'Friend 0' })
    expect(backup.contacts[0].extra).toBeUndefined()
  })

  it('a part of the chats cannot be opened as the backup, or the other way round', async () => {
    const session = randomBase64url(32)
    const part = [['direct:x', [{ id: '1', text: 'hi' }]]]
    const sealed = await sealMove(session, 'chats', part)
    expect(await openMove(session, 'chats', sealed)).toEqual(part)
    expect(await openHandover(session, sealed)).toBeNull()
    expect(await openMove(session, 'chats', await sealHandover(session, backup))).toBeNull()
  })

  it('chats split into parts within the budget, keeping every post in order', () => {
    const posts = (n, ch) =>
      Array.from({ length: n }, (_, i) => ({ id: `${ch}${i}`, t: 'x'.repeat(50) }))
    const byChannel = new Map([
      ['direct:a', posts(30, 'a')],
      ['self:me', posts(5, 's')],
    ])
    const parts = chatParts(byChannel, 1000)
    expect(parts.length).toBeGreaterThan(1)
    for (const p of parts) {
      expect(validChatPart(p)).toBe(true)
      expect(JSON.stringify(p).length).toBeLessThan(1500)
    }
    const back = new Map()
    for (const p of parts)
      for (const [ch, list] of p) back.set(ch, [...(back.get(ch) ?? []), ...list])
    expect(back).toEqual(byChannel)
    expect(chatParts(new Map())).toEqual([])
    expect(validChatPart([['x', 'nope']])).toBe(false)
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
