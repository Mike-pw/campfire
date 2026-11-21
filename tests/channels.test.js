import { describe, expect, it } from 'vitest'
import { directChannel, pairingChannel } from '../src/channels.js'
import { randomBase64url } from '../src/crypto.js'

const ALICE = 'A'.repeat(22)
const BOB = 'b'.repeat(22)
const CAROL = 'C'.repeat(21) + '1'

describe('directChannel', () => {
  it('derives the same room on both phones', async () => {
    const secret = randomBase64url(32)
    const aliceView = await directChannel(ALICE, { userId: BOB, pairSecret: secret, name: 'Bob' })
    const bobView = await directChannel(BOB, { userId: ALICE, pairSecret: secret, name: 'Alice' })
    expect(aliceView.roomId).toBe(bobView.roomId)
    expect(aliceView.password).toBe(bobView.password)
    expect(aliceView.members).toEqual(bobView.members)
    expect(aliceView.peerUserId).toBe(BOB)
    expect(bobView.peerUserId).toBe(ALICE)
  })

  it('keeps room id and password independent', async () => {
    const ch = await directChannel(ALICE, {
      userId: BOB,
      pairSecret: randomBase64url(32),
      name: 'B',
    })
    expect(ch.roomId).not.toBe(ch.password)
    expect(ch.type).toBe('direct')
  })

  it('gives different friendships unrelated rooms (privacy)', async () => {
    const ab = await directChannel(ALICE, {
      userId: BOB,
      pairSecret: randomBase64url(32),
      name: 'B',
    })
    const ac = await directChannel(ALICE, {
      userId: CAROL,
      pairSecret: randomBase64url(32),
      name: 'C',
    })
    expect(ab.roomId).not.toBe(ac.roomId)
  })
})

describe('pairingChannel', () => {
  it('is deterministic per secret and differs from chat rooms', async () => {
    const secret = randomBase64url(32)
    const p1 = await pairingChannel(secret)
    const p2 = await pairingChannel(secret)
    const chat = await directChannel(ALICE, { userId: BOB, pairSecret: secret, name: 'B' })
    expect(p1.roomId).toBe(p2.roomId)
    expect(p1.roomId).not.toBe(chat.roomId)
    expect(p1.roomId).not.toBe(p1.password)
  })
})

describe('groupKeys / groupChannel', () => {
  it('every member derives the same room and id; id reveals nothing of the room', async () => {
    const { groupChannel, groupKeys } = await import('../src/channels.js')
    const secret = randomBase64url(32)
    const a = await groupKeys(secret)
    const b = await groupKeys(secret)
    expect(a).toEqual(b)
    expect(a.id).toMatch(/^[A-Za-z0-9_-]{16}$/)
    expect(a.roomId.startsWith(a.id)).toBe(false)
    const ch = await groupChannel({ id: a.id, secret, members: [ALICE], name: 'G' })
    expect(ch).toMatchObject({ id: `group:${a.id}`, type: 'group', roomId: a.roomId })
    expect(await groupKeys(randomBase64url(32))).not.toEqual(a)
  })
})
