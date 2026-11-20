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
