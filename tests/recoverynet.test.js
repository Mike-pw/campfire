import { describe, expect, it } from 'vitest'
import { randomBase64url } from '../src/crypto.js'
import { openPieces } from '../src/recovery.js'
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
  for (const n of names) {
    const store = new Map()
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
        await (kind === 'piece' ? peer.onPiece(id(n), data) : peer.onAck(id(n), data))
        return true
      },
    })
    phones.set(n, net)
  }
  return { phones, online, befriend, contactsOf }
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
