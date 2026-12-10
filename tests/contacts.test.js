import { beforeEach, describe, expect, it } from 'vitest'
import { MAX_CONTACTS } from '../src/config.js'
import {
  addContact,
  getContact,
  isBlocked,
  listBlocked,
  listContacts,
  clearMoved,
  moveContact,
  removeContact,
  renameContact,
  sealContact,
  setNextSecret,
  unblock,
} from '../src/contacts.js'
import { randomBase64url } from '../src/crypto.js'

// Minimal in-memory localStorage for Node.
beforeEach(() => {
  const data = new Map()
  globalThis.localStorage = {
    getItem: (k) => (data.has(k) ? data.get(k) : null),
    setItem: (k, v) => data.set(k, String(v)),
    removeItem: (k) => data.delete(k),
  }
})

const userId = (n) => `user${String(n).padStart(4, '0')}${'x'.repeat(14)}` // 22 base62 chars
const friend = (n, name = `Friend ${n}`) => ({
  userId: userId(n),
  name,
  pairSecret: randomBase64url(32),
})

describe('contacts', () => {
  it('adds, lists and gets contacts', () => {
    const c = addContact(friend(1, '  Alex  '), 123)
    expect(c).toMatchObject({ userId: userId(1), name: 'Alex', addedAt: 123 })
    expect(listContacts()).toHaveLength(1)
    expect(getContact(userId(1)).name).toBe('Alex')
    expect(getContact(userId(2))).toBeNull()
  })

  it('re-pairing replaces the existing entry with the new secret', () => {
    addContact(friend(1))
    const again = friend(1, 'Alex again')
    addContact(again)
    expect(listContacts()).toHaveLength(1)
    expect(getContact(userId(1)).pairSecret).toBe(again.pairSecret)
  })

  it(`caps at MAX_CONTACTS (${MAX_CONTACTS})`, () => {
    for (let i = 0; i < MAX_CONTACTS; i++) addContact(friend(i))
    expect(() => addContact(friend(MAX_CONTACTS))).toThrow('Too many contacts')
    expect(() => addContact(friend(0, 'Still fine'))).not.toThrow() // replacing is allowed
  })

  it('falls back to "Friend" for an unusable name', () => {
    expect(addContact(friend(1, '   ')).name).toBe('Friend')
  })

  it('rejects invalid userIds and secrets', () => {
    expect(() => addContact({ ...friend(1), userId: 'short' })).toThrow()
    expect(() => addContact({ ...friend(1), pairSecret: 'nope' })).toThrow()
  })

  it('renames', () => {
    addContact(friend(1))
    renameContact(userId(1), 'Sam')
    expect(getContact(userId(1)).name).toBe('Sam')
    expect(() => renameContact(userId(1), '')).toThrow()
  })

  it('remove deletes the secret and blocks; re-adding needs an explicit unblock', () => {
    addContact(friend(1))
    removeContact(userId(1))
    expect(getContact(userId(1))).toBeNull()
    expect(isBlocked(userId(1))).toBe(true)
    expect(listBlocked()).toEqual([userId(1)])
    expect(() => addContact(friend(1))).toThrow('Blocked')
    unblock(userId(1))
    expect(() => addContact(friend(1))).not.toThrow()
  })

  it('ignores corrupted or tampered storage', () => {
    localStorage.setItem('campfire.contacts.v1', '{not json')
    expect(listContacts()).toEqual([])
    localStorage.setItem(
      'campfire.contacts.v1',
      JSON.stringify([{ userId: 'x', name: 'Bad', pairSecret: 'y', addedAt: 1 }, 42, null]),
    )
    expect(listContacts()).toEqual([])
  })

  it('throws when storage is unavailable instead of pretending to save', () => {
    globalThis.localStorage = {
      getItem: () => null,
      setItem: () => {
        throw new Error('quota')
      },
    }
    expect(() => addContact(friend(1))).toThrow('Storage unavailable')
  })
})

describe('introduced contacts', async () => {
  const { metInPerson } = await import('../src/contacts.js')
  it('only contacts without `via` were met in person', () => {
    expect(metInPerson({ userId: 'x' })).toBe(true)
    expect(metInPerson({ userId: 'x', via: 'y' })).toBe(false)
    expect(metInPerson(null)).toBe(false)
  })

  it('a friend who moved to a new phone keeps name and secret under the new id', () => {
    const f = addContact(friend(1, 'Alex'), 5)
    const moved = moveContact(userId(1), userId(9), {}, 99)
    expect(moved).toMatchObject({ userId: userId(9), name: 'Alex', pairSecret: f.pairSecret })
    expect(moved.movedAt).toBe(99)
    expect(getContact(userId(1))).toBeNull()
    expect(isBlocked(userId(1))).toBe(false) // moving is not removing
    expect(moved).toMatchObject({ movedFrom: userId(1), notice: 'moved' })
    clearMoved(userId(9))
    expect(getContact(userId(9)).notice).toBeUndefined()
    expect(getContact(userId(9)).movedFrom).toBe(userId(1))
    expect(() => moveContact(userId(2), userId(3))).toThrow()
    removeContact(userId(4))
    addContact(friend(5))
    expect(() => moveContact(userId(5), userId(4))).toThrow() // never onto a blocked id
  })
})

describe('stored contacts this version can’t read', () => {
  it('are kept when another contact is added, renamed or removed', () => {
    addContact(friend(1))
    const stored = JSON.parse(localStorage.getItem('campfire.contacts.v1'))
    localStorage.setItem(
      'campfire.contacts.v1',
      JSON.stringify([...stored, { userId: 'odd', fromNewerVersion: true }]),
    )
    addContact(friend(2))
    renameContact(userId(2), 'Sam')
    removeContact(userId(1))
    const after = JSON.parse(localStorage.getItem('campfire.contacts.v1'))
    expect(after.some((c) => c.userId === 'odd')).toBe(true)
    expect(listContacts().map((c) => c.name)).toEqual(['Sam'])
  })
})

describe('met again on a friend\u2019s new phone (they lost the old one)', () => {
  it('the old record takes the new id and the new pair secret, met in person', () => {
    const old = addContact({ ...friend(1, 'Alex'), via: userId(7) })
    const fresh = addContact(friend(9, 'alex'))
    const moved = moveContact(userId(1), userId(9), {
      pairSecret: fresh.pairSecret,
      notice: 'newphone',
    })
    expect(moved).toMatchObject({ userId: userId(9), name: 'Alex', notice: 'newphone' })
    expect(moved.pairSecret).toBe(fresh.pairSecret)
    expect(moved.pairSecret).not.toBe(old.pairSecret)
    expect(moved.via).toBeUndefined()
    expect(listContacts().map((c) => c.userId)).toEqual([userId(9)]) // one Alex, not two
  })
})

describe('sealing a friendship (docs/WHO_CAN_READ.md)', () => {
  it('a pairing with a key exchange is sealed; an introduction is not', () => {
    expect(addContact({ ...friend(1), sealed: true }).sealed).toBe(true)
    expect(addContact({ ...friend(2), via: userId(1) }).sealed).toBeUndefined()
  })
  it('waits under the next secret, then takes it for good', () => {
    const c = addContact(friend(1))
    const next = randomBase64url(32)
    expect(setNextSecret(c.userId, next).next).toBe(next)
    const sealed = sealContact(c.userId)
    expect(sealed).toMatchObject({ pairSecret: next, sealed: true })
    expect(sealed.next).toBeUndefined()
    // Once sealed, no new "next" can replace the secret.
    setNextSecret(c.userId, randomBase64url(32))
    expect(getContact(c.userId).next).toBeUndefined()
    expect(sealContact(c.userId).pairSecret).toBe(next)
  })
  it('meeting again on a new phone: the new secret and its sealing replace the old', () => {
    const c = addContact(friend(1))
    setNextSecret(c.userId, randomBase64url(32))
    const fresh = randomBase64url(32)
    const moved = moveContact(c.userId, userId(2), {
      pairSecret: fresh,
      sealed: true,
      notice: 'newphone',
    })
    expect(moved).toMatchObject({ pairSecret: fresh, sealed: true })
    expect(moved.next).toBeUndefined()
  })
  it('a move keeps whatever the friendship had', () => {
    const c = addContact({ ...friend(1), sealed: true })
    expect(moveContact(c.userId, userId(2)).sealed).toBe(true)
  })
})
