import { describe, expect, it } from 'vitest'
import { randomBase64url } from '../src/crypto.js'
import { checkReveal, moveCommit, moveReveal, openPieces, pairScope } from '../src/recovery.js'
import { createRecoveryNet } from '../src/recoverynet.js'

const id = (n) => n.padEnd(22, 'x') // a well-formed user id per name
let clock = 1_800_000_000_000

// A small world of phones. Friendships are symmetric and met in person unless `via` is given.
function world(names) {
  const phones = new Map()
  const online = new Set(names)
  const contactsOf = new Map(names.map((n) => [n, []]))
  const befriend = (a, b, via) => {
    const pairSecret = randomBase64url(32)
    contactsOf.get(a).push({ userId: id(b), name: b, pairSecret, addedAt: clock, via })
    contactsOf.get(b).push({ userId: id(a), name: a, pairSecret, addedAt: clock, via })
  }
  const nameOf = (userId) => names.find((n) => id(n) === userId)
  const stores = new Map()
  for (const n of names) {
    const store = new Map()
    stores.set(n, store)
    const net = createRecoveryNet({
      load: async (k) => structuredClone(store.get(k) ?? null),
      save: async (k, v) => void store.set(k, structuredClone(v)),
      me: () => ({ userId: id(n), name: n }),
      contacts: () => contactsOf.get(n),
      friends: () => contactsOf.get(n).filter((c) => !c.via),
      groups: () => [],
      now: () => clock,
      send: async (userId, kind, data) => {
        const to = nameOf(userId)
        if (!online.has(to) || !online.has(n)) return false
        const peer = phones.get(to)
        const handle = { piece: peer.onPiece, ack: peer.onAck, drop: peer.onDrop }[kind]
        await handle(id(n), data)
        return true
      },
    })
    phones.set(n, net)
  }
  return { phones, online, befriend, contactsOf, stores }
}

describe('handing out and keeping recovery pieces', () => {
  it('one friend met in person: nothing handed out (they alone could restore you)', async () => {
    const w = world(['me', 'a', 'b'])
    w.befriend('me', 'a')
    w.befriend('me', 'b', 'a'.padEnd(22, 'x')) // introduced: doesn't count
    await w.phones.get('me').refresh()
    expect(w.phones.get('me').status()).toMatchObject({ met: 1, k: null, needMore: 1, holders: 0 })
    expect(w.phones.get('a').status().holding).toBe(0)
  })

  it('two friends met in person: both keep a piece, both are needed', async () => {
    const w = world(['me', 'a', 'b'])
    w.befriend('me', 'a')
    w.befriend('me', 'b')
    await w.phones.get('me').refresh()
    expect(w.phones.get('me').status()).toMatchObject({ met: 2, k: 2, holders: 2 })
    const a = w.phones.get('a').heldFor(id('me'))
    expect(await openPieces([a])).toBeNull()
    expect((await openPieces([a, w.phones.get('b').heldFor(id('me'))])).me.name).toBe('me')
  })

  it('every friend met in person keeps a piece; any 3 open my backup', async () => {
    const w = world(['me', 'a', 'b', 'c', 'd', 'intro'])
    for (const f of ['a', 'b', 'c', 'd']) w.befriend('me', f)
    w.befriend('me', 'intro', id('a')) // introduced, not met: holds nothing
    await w.phones.get('me').refresh()
    expect(w.phones.get('me').status()).toMatchObject({ met: 4, k: 3, holders: 4 })
    expect(w.phones.get('intro').status().holding).toBe(0)
    const pieces = ['a', 'c', 'd'].map((f) => w.phones.get(f).heldFor(id('me')))
    const backup = await openPieces(pieces)
    expect(backup.me).toEqual({ userId: id('me'), name: 'me' })
    expect(backup.contacts.map((c) => c.name).sort()).toEqual(['a', 'b', 'c', 'd', 'intro'])
    expect(backup.moveSecret).toBe(w.phones.get('me').moveSecret())
  })

  it('a friend who was away gets their piece when they next show up', async () => {
    const w = world(['me', 'a', 'b', 'c'])
    for (const f of ['a', 'b', 'c']) w.befriend('me', f)
    w.online.delete('c')
    await w.phones.get('me').refresh()
    expect(w.phones.get('me').status().holders).toBe(2)
    w.online.add('c')
    await w.phones.get('me').offer(id('c'))
    expect(w.phones.get('me').status().holders).toBe(3)
    expect(await w.phones.get('me').offer(id('c'))).toBe(false) // already has it
  })

  it('nothing changed: no new generation; a new friend: a new one for everyone', async () => {
    const w = world(['me', 'a', 'b', 'c', 'd'])
    for (const f of ['a', 'b', 'c']) w.befriend('me', f)
    await w.phones.get('me').refresh()
    const first = w.phones.get('a').heldFor(id('me')).bid
    clock += 1000
    await w.phones.get('me').refresh()
    expect(w.phones.get('a').heldFor(id('me')).bid).toBe(first)
    w.befriend('me', 'd')
    clock += 1000
    await w.phones.get('me').refresh()
    const second = w.phones.get('a').heldFor(id('me')).bid
    expect(second).not.toBe(first)
    expect(w.phones.get('d').heldFor(id('me')).bid).toBe(second)
  })

  it('pieces from strangers or junk are ignored; removed friends’ pieces are forgotten', async () => {
    const w = world(['me', 'a', 'b', 'c'])
    for (const f of ['a', 'b', 'c']) w.befriend('me', f)
    await w.phones.get('me').refresh()
    const a = w.phones.get('a')
    await a.onPiece(id('z'), w.phones.get('b').heldFor(id('me')) ?? {})
    await a.onPiece(id('me'), { junk: true })
    expect(a.status().holding).toBe(1)
    w.contactsOf.set('a', [])
    await a.tidy()
    expect(a.status().holding).toBe(0)
  })
})

describe('choosing your recovery friends', () => {
  const setup = async () => {
    const w = world(['me', 'a', 'b', 'c', 'd', 'e'])
    for (const f of ['a', 'b', 'c', 'd', 'e']) w.befriend('me', f)
    await w.phones.get('me').refresh()
    clock += 1000 // a later generation (newest piece wins)
    return w
  }
  const holding = (w) => ['a', 'b', 'c', 'd', 'e'].filter((f) => w.phones.get(f).heldFor(id('me')))

  it('only the friends you pick keep a piece; with 3 picked, any 2 open it', async () => {
    const w = await setup()
    expect(holding(w)).toEqual(['a', 'b', 'c', 'd', 'e'])
    await w.phones.get('me').choose([id('a'), id('b'), id('c')])
    expect(holding(w)).toEqual(['a', 'b', 'c'])
    expect(w.phones.get('me').status()).toMatchObject({ picked: 3, k: 2, waitingToForget: 0 })
    const [a, b] = ['a', 'b'].map((f) => w.phones.get(f).heldFor(id('me')))
    expect(await openPieces([a])).toBeNull()
    expect((await openPieces([a, b])).me.name).toBe('me')
  })

  it('friends taken off the list are asked to delete their piece, and the move secret changes', async () => {
    const w = await setup()
    const before = w.phones.get('me').moveSecret()
    w.online.delete('e') // away: asked again when they're back
    await w.phones.get('me').choose([id('a'), id('b'), id('c')])
    expect(w.phones.get('d').heldFor(id('me'))).toBeNull()
    expect(w.phones.get('e').heldFor(id('me'))).not.toBeNull()
    expect(w.phones.get('me').status().waitingToForget).toBe(1)
    const after = w.phones.get('me').moveSecret()
    expect(after).not.toBe(before)
    // The new backup carries the new move secret, so an old copy can't prove a move.
    const [a, b] = ['a', 'b'].map((f) => w.phones.get(f).heldFor(id('me')))
    expect((await openPieces([a, b])).moveSecret).toBe(after)
    w.online.add('e')
    await w.phones.get('me').offer(id('e'))
    expect(w.phones.get('e').heldFor(id('me'))).toBeNull()
    expect(w.phones.get('me').status().waitingToForget).toBe(0)
  })

  it('only the owner can ask for their piece to be deleted', async () => {
    const w = await setup()
    await w.phones.get('a').onDrop(id('b'), { drop: true }) // b asking about me's piece: no
    expect(w.phones.get('a').heldFor(id('me'))).not.toBeNull()
  })

  it('needs 2 to 7 friends met in person; back to everyone with null', async () => {
    const w = await setup()
    await expect(w.phones.get('me').choose([id('a')])).rejects.toThrow()
    await expect(w.phones.get('me').choose([id('a'), 'n'.repeat(22)])).rejects.toThrow() // not met
    await w.phones.get('me').choose([id('a'), id('b')])
    expect(holding(w)).toEqual(['a', 'b'])
    await w.phones.get('me').choose(null)
    expect(holding(w)).toEqual(['a', 'b', 'c', 'd', 'e'])
    expect(w.phones.get('me').status()).toMatchObject({ chosen: null, k: 3 })
  })

  it('an old copy of the backup can no longer prove a 1:1 move once friends have the new commitment', async () => {
    const w = await setup()
    const oldSecret = w.phones.get('me').moveSecret()
    const sam = id('a') // a friend checking a move claim for me
    const oldCommit = await moveCommit(oldSecret, pairScope(sam), id('me'))
    await w.phones.get('me').choose([id('a'), id('b'), id('c')])
    const newSecret = w.phones.get('me').moveSecret()
    const newCommit = await moveCommit(newSecret, pairScope(sam), id('me'))
    // Dropped friends' copy has only the old secret: refused by a friend with the new commitment.
    const fromOldCopy = await moveReveal(oldSecret, pairScope(sam), id('me'))
    expect(await checkReveal(fromOldCopy, newCommit)).toBe(false)
    // The newest backup reveals both, so a friend who missed the update still accepts it.
    const [a, b] = ['a', 'b'].map((f) => w.phones.get(f).heldFor(id('me')))
    const backup = await openPieces([a, b])
    expect(backup.oldMoveSecrets).toEqual([oldSecret])
    const reveals = await Promise.all(
      [backup.moveSecret, ...backup.oldMoveSecrets].map((x) =>
        moveReveal(x, pairScope(sam), id('me')),
      ),
    )
    expect(await checkReveal(reveals[0], newCommit)).toBe(true)
    expect(await checkReveal(reveals[1], oldCommit)).toBe(true)
    // Scoped per friend: a reveal for one friend says nothing about another.
    expect(
      await checkReveal(reveals[0], await moveCommit(newSecret, pairScope(id('b')), id('me'))),
    ).toBe(false)
  })
})
