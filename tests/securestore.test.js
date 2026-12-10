import { beforeEach, describe, expect, it, vi } from 'vitest'

// Minimal in-memory localStorage, and a stand-in for the encrypted vault's share store (the
// real one encrypts each record; that part is tested in vault.test.js).
let mem
beforeEach(() => {
  mem = new Map()
  globalThis.localStorage = {
    getItem: (k) => (mem.has(k) ? mem.get(k) : null),
    setItem: (k, v) => mem.set(k, String(v)),
    removeItem: (k) => mem.delete(k),
  }
  vi.resetModules()
})
const fakeVault = (opts = {}) => {
  const shares = new Map()
  return {
    shares,
    saveShare: async (id, value) => void (opts.drop ? null : shares.set(id, value)),
    getShare: async (id) => shares.get(id) ?? null,
  }
}
const CONTACTS = 'campfire.contacts.v1'

describe('contacts and group secrets, kept encrypted', () => {
  it('moves them out of plain localStorage once, and reads them back the same', async () => {
    const store = await import('../src/store.js')
    const plain = JSON.stringify([{ userId: 'x', pairSecret: 's' }])
    localStorage.setItem(CONTACTS, plain)
    const vault = fakeVault()
    expect(await store.useSecureStore(vault)).toBe(true)
    expect(localStorage.getItem(CONTACTS)).toBeNull() // the plain copy is gone
    expect(vault.shares.get(`secure:${CONTACTS}`)).toBe(plain)
    expect(store.readSecure(CONTACTS)).toBe(plain)
  })

  it('after loading, changes go to the vault and never to localStorage', async () => {
    const store = await import('../src/store.js')
    const vault = fakeVault()
    await store.useSecureStore(vault)
    store.writeSecure(CONTACTS, '[1]')
    await store.secureSaved()
    expect(localStorage.getItem(CONTACTS)).toBeNull()
    expect(vault.shares.get(`secure:${CONTACTS}`)).toBe('[1]')
    expect(store.readSecure(CONTACTS)).toBe('[1]')
  })

  it('if the vault can’t keep it, nothing is moved or lost', async () => {
    const store = await import('../src/store.js')
    localStorage.setItem(CONTACTS, '[2]')
    expect(await store.useSecureStore(fakeVault({ drop: true }))).toBe(false)
    expect(localStorage.getItem(CONTACTS)).toBe('[2]')
    expect(store.readSecure(CONTACTS)).toBe('[2]') // still works from the old place
  })

  it('without a vault (a browser that can’t store), it keeps working as before', async () => {
    const store = await import('../src/store.js')
    expect(await store.useSecureStore(null)).toBe(false)
    store.writeSecure(CONTACTS, '[3]')
    expect(localStorage.getItem(CONTACTS)).toBe('[3]')
  })

  it('contacts and groups use it (and the contact list survives a reload)', async () => {
    const vault = fakeVault()
    const store = await import('../src/store.js')
    await store.useSecureStore(vault)
    const contacts = await import('../src/contacts.js')
    contacts.addContact({ userId: 'u'.padEnd(22, 'x'), name: 'Sam', pairSecret: 'a'.repeat(43) })
    await store.secureSaved()
    expect(localStorage.getItem(CONTACTS)).toBeNull()
    vi.resetModules() // "restart"
    const store2 = await import('../src/store.js')
    await store2.useSecureStore(vault)
    const contacts2 = await import('../src/contacts.js')
    expect(contacts2.listContacts().map((c) => c.name)).toEqual(['Sam'])
  })

  it('read marks, "Delivered" and last-talked times are kept encrypted too (and moved once)', async () => {
    localStorage.setItem('campfire.activity.v1', '{"old":1}')
    const store = await import('../src/store.js')
    const vault = fakeVault()
    await store.useSecureStore(vault)
    expect(localStorage.getItem('campfire.activity.v1')).toBeNull()
    expect(store.getActivity()).toEqual({ old: 1 })
    store.markRead('direct:abc', 5)
    store.markDelivered('direct:abc', 6)
    store.touchActivity('abc', 7)
    store.setForgetCutoff('group:g', 8)
    await store.secureSaved()
    for (const k of ['read', 'delivered', 'activity', 'forgot'])
      expect(localStorage.getItem(`campfire.${k}.v1`)).toBeNull()
    expect(store.getReadMarks()['direct:abc']).toBe(5)
    expect(store.getDelivered('direct:abc')).toBe(6)
    expect(store.forgetCutoff('group:g')).toBe(8)
    expect(JSON.parse(vault.shares.get('secure:campfire.read.v1'))).toEqual({ 'direct:abc': 5 })
  })

  it('only keys it loads at startup can be used (others would be lost on restart)', async () => {
    const store = await import('../src/store.js')
    await store.useSecureStore(fakeVault())
    expect(() => store.writeSecure('campfire.something-new.v1', '1')).toThrow()
    expect(() => store.readSecure('campfire.something-new.v1')).toThrow()
    for (const key of ['campfire.mailchain.v1', 'campfire.movecommits.v1'])
      expect(store.SECURE_KEYS).toContain(key)
  })
})
