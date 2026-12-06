// Contacts and blocked list (localStorage). Holds each friend's pairSecret: needed to reconnect.
// Never holds message text.
import { MAX_CONTACTS } from './config.js'
import { SECRET_RE, USER_ID_RE } from './pairing.js'
import { normalizeName, readSecure, writeSecure } from './store.js'

const CONTACTS_KEY = 'campfire.contacts.v1'
const BLOCKED_KEY = 'campfire.blocked.v1'

function loadList(key) {
  try {
    const value = JSON.parse(readSecure(key) ?? '[]')
    return Array.isArray(value) ? value : []
  } catch {
    return []
  }
}

function save(key, value) {
  if (!writeSecure(key, JSON.stringify(value))) throw new Error('Storage unavailable')
}

// Write contacts back, keeping stored records this version can't read (damaged, or from a newer
// version) as they are, never silently dropping them. Unreadable storage is never overwritten.
function saveContacts(list) {
  let all
  try {
    all = JSON.parse(readSecure(CONTACTS_KEY) ?? '[]')
  } catch {
    throw new Error('Storage unreadable')
  }
  const unread = Array.isArray(all) ? all.filter((c) => !isValidContact(c)) : []
  save(CONTACTS_KEY, [...unread, ...list])
}

const isValidContact = (c) =>
  c !== null &&
  typeof c === 'object' &&
  USER_ID_RE.test(c.userId) &&
  SECRET_RE.test(c.pairSecret) &&
  normalizeName(c.name) === c.name &&
  Number.isSafeInteger(c.addedAt) &&
  (c.via === undefined || USER_ID_RE.test(c.via)) &&
  (c.movedAt === undefined || Number.isSafeInteger(c.movedAt)) &&
  (c.movedFrom === undefined || USER_ID_RE.test(c.movedFrom)) &&
  (c.notice === undefined || NOTICES.includes(c.notice)) &&
  (c.refused === undefined ||
    (Array.isArray(c.refused) &&
      c.refused.length <= MAX_REFUSED &&
      c.refused.every((id) => USER_ID_RE.test(id))))

// What the chat shows once: they moved to a new phone, or you met again on their new phone after
// they lost the old one. ('disputed': from test builds, kept readable.)
const NOTICES = ['moved', 'newphone', 'disputed']
const MAX_REFUSED = 10 // `refused`: from test builds, kept readable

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
  saveContacts([...others, contact])
  return contact
}

// A friend is on a new phone (docs/MOVING_PHONES.md): same friend, same chat, new id.
// - 'moved': their old phone handed everything over (same pair secret, proven by the caller).
// - 'newphone': they lost it and we met again: the pair secret from scanning, met in person.
// `movedFrom`: their old id, so the chat can say so. The old phone is left behind: nothing here
// connects to it any more.
export function moveContact(fromId, toId, { pairSecret, notice = 'moved' } = {}, now = Date.now()) {
  const list = listContacts()
  const old = list.find((c) => c.userId === fromId)
  if (!old || !USER_ID_RE.test(toId) || isBlocked(toId)) throw new Error('Cannot move')
  const moved = { ...old, userId: toId, movedAt: now, movedFrom: fromId, notice }
  if (pairSecret) moved.pairSecret = pairSecret
  if (notice === 'newphone') delete moved.via // met in person now
  delete moved.refused
  if (!isValidContact(moved)) throw new Error('Invalid contact')
  saveContacts([...list.filter((c) => c.userId !== fromId && c.userId !== toId), moved])
  return moved
}

export function clearMoved(userId) {
  saveContacts(
    listContacts().map((c) => {
      if (c.userId !== userId) return c
      const rest = { ...c }
      delete rest.notice
      return rest
    }),
  )
}

export function renameContact(userId, name) {
  const clean = normalizeName(name)
  if (!clean) throw new Error('Invalid name')
  saveContacts(listContacts().map((c) => (c.userId === userId ? { ...c, name: clean } : c)))
}

// Deletes the contact and its secret, and blocks the userId (re-adding needs an explicit unblock).
export function removeContact(userId) {
  saveContacts(listContacts().filter((c) => c.userId !== userId))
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
