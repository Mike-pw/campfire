// Contacts and blocked list (localStorage). Holds each friend's pairSecret: needed to reconnect.
// Never holds message text.
import { MAX_CONTACTS } from './config.js'
import { SECRET_RE, USER_ID_RE } from './pairing.js'
import { normalizeName, read, write } from './store.js'

const CONTACTS_KEY = 'campfire.contacts.v1'
const BLOCKED_KEY = 'campfire.blocked.v1'

function loadList(key) {
  try {
    const value = JSON.parse(read(key) ?? '[]')
    return Array.isArray(value) ? value : []
  } catch {
    return []
  }
}

function save(key, value) {
  if (!write(key, JSON.stringify(value))) throw new Error('Storage unavailable')
}

const isValidContact = (c) =>
  c !== null &&
  typeof c === 'object' &&
  USER_ID_RE.test(c.userId) &&
  SECRET_RE.test(c.pairSecret) &&
  normalizeName(c.name) === c.name &&
  Number.isSafeInteger(c.addedAt) &&
  (c.via === undefined || USER_ID_RE.test(c.via)) &&
  (c.movedAt === undefined || Number.isSafeInteger(c.movedAt))

// Met in person (paired by scanning), as opposed to introduced by a friend (`via`).
export const metInPerson = (c) => Boolean(c) && c.via === undefined

export function listContacts() {
  return loadList(CONTACTS_KEY).filter(isValidContact)
}

export function getContact(userId) {
  return listContacts().find((c) => c.userId === userId) ?? null
}

export function isBlocked(userId) {
  return loadList(BLOCKED_KEY).includes(userId)
}

// Re-pairing with an existing contact replaces it (new secret).
// `via`: the friend who introduced us (CAMPFIRE_V1.md 5.4 `intro`); absent = met in person.
export function addContact({ userId, name, pairSecret, via }, now = Date.now()) {
  if (isBlocked(userId)) throw new Error('Blocked')
  const others = listContacts().filter((c) => c.userId !== userId)
  if (others.length >= MAX_CONTACTS) throw new Error('Too many contacts')
  const contact = { userId, name: normalizeName(name) ?? 'Friend', pairSecret, addedAt: now }
  if (via) contact.via = via
  if (!isValidContact(contact)) throw new Error('Invalid contact')
  save(CONTACTS_KEY, [...others, contact])
  return contact
}

// A friend moved to a new phone (CAMPFIRE_V1.md 5.4): same friend, same pair secret, new id.
// `movedAt` stays until you've seen the notice ("compare words when you next meet").
export function moveContact(fromId, toId, now = Date.now()) {
  const list = listContacts()
  const old = list.find((c) => c.userId === fromId)
  if (!old || !USER_ID_RE.test(toId) || isBlocked(toId)) throw new Error('Cannot move')
  const moved = { ...old, userId: toId, movedAt: now }
  save(CONTACTS_KEY, [...list.filter((c) => c.userId !== fromId && c.userId !== toId), moved])
  return moved
}

export function clearMoved(userId) {
  save(
    CONTACTS_KEY,
    listContacts().map((c) => {
      if (c.userId !== userId) return c
      const rest = { ...c }
      delete rest.movedAt
      return rest
    }),
  )
}

export function renameContact(userId, name) {
  const clean = normalizeName(name)
  if (!clean) throw new Error('Invalid name')
  save(
    CONTACTS_KEY,
    listContacts().map((c) => (c.userId === userId ? { ...c, name: clean } : c)),
  )
}

// Deletes the contact and its secret, and blocks the userId (re-adding needs an explicit unblock).
export function removeContact(userId) {
  save(
    CONTACTS_KEY,
    listContacts().filter((c) => c.userId !== userId),
  )
  if (!isBlocked(userId)) save(BLOCKED_KEY, [...loadList(BLOCKED_KEY), userId])
}

export function listBlocked() {
  return loadList(BLOCKED_KEY).filter((id) => USER_ID_RE.test(id))
}

export function unblock(userId) {
  save(
    BLOCKED_KEY,
    loadList(BLOCKED_KEY).filter((id) => id !== userId),
  )
}
