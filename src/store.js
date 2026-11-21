// Tiny localStorage helpers. Only small, non-message data is ever stored (spec §2).
// Every access is wrapped: storage can be unavailable (private mode, blocked site data).
import { MAX_NAME } from './config.js'

const NAME_KEY = 'campfire.name.v1'

export function read(key) {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}

export function write(key, value) {
  try {
    localStorage.setItem(key, value)
    return true
  } catch {
    return false
  }
}

// Control characters and bidi overrides could make a name render misleadingly next to its
// fingerprint, so they're stripped. Length is counted in code points (emoji count as one).
const UNSAFE_CHARS = /[\p{Cc}‎‏‪-‮⁦-⁩]/gu

export function normalizeName(raw) {
  if (typeof raw !== 'string') return null
  const name = raw.replace(UNSAFE_CHARS, '').trim()
  const length = [...name].length
  return length >= 1 && length <= MAX_NAME ? name : null
}

export function getName() {
  return normalizeName(read(NAME_KEY))
}

export function setName(raw) {
  const name = normalizeName(raw)
  if (!name) throw new Error('Invalid name')
  write(NAME_KEY, name)
  return name
}

// When you last looked at each conversation (channelId -> post timestamp). Timestamps only,
// never message text: used to show unread conversations in bold.
const READ_KEY = 'campfire.read.v1'

export function getReadMarks() {
  try {
    const marks = JSON.parse(read(READ_KEY) ?? '{}')
    return marks && typeof marks === 'object' && !Array.isArray(marks) ? marks : {}
  } catch {
    return {}
  }
}

export function markRead(channelId, ts) {
  const marks = getReadMarks()
  if (!Number.isSafeInteger(ts) || (marks[channelId] ?? 0) >= ts) return
  write(READ_KEY, JSON.stringify({ ...marks, [channelId]: ts }))
}

export function forgetReadMark(channelId) {
  const marks = getReadMarks()
  delete marks[channelId]
  write(READ_KEY, JSON.stringify(marks))
}
