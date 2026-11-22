// Tappable links in messages (PURE: no DOM, unit-tested).
//
// Safety rules:
// - Only http(s) URLs typed out in full ("https://…"); bare "example.com" stays plain text.
// - Never Campfire's own address: pairing and group codes are for in-person scanning only, so a
//   pasted code must not become a one-tap remote pairing.
// - No previews, ever: Campfire never fetches a link. Opening one is your choice, in your browser.
// - The shown text is what was sent, except lookalike international hosts (shown encoded).
import { CANONICAL_ORIGIN } from './config.js'

const URL_RE = /\bhttps?:\/\/[^\s<>"']+/gi
// Sentence punctuation right after a link isn't part of it ("see https://x.org/a.").
const TRAILING_RE = /[.,!?;:'")\]}]+$/

function safeUrl(raw) {
  let url
  try {
    url = new URL(raw)
  } catch {
    return null
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return null
  if (!url.hostname || url.username || url.password) return null // no "https://bank@evil"
  const own = new URL(CANONICAL_ORIGIN)
  if (url.hostname.replace(/\.$/, '') === own.hostname) return null
  return url.href
}

// "text with https://a.b/c links" → [{ text }, { text, href }, { text }]
export function splitLinks(text) {
  const parts = []
  let at = 0
  for (const match of String(text).matchAll(URL_RE)) {
    let raw = match[0]
    const trail = raw.match(TRAILING_RE)?.[0] ?? ''
    // Keep a closing bracket that pairs with one inside the link (Wikipedia-style URLs).
    if (trail.startsWith(')') && raw.slice(0, -trail.length).includes('(')) {
      raw = raw.slice(0, raw.length - trail.length + 1)
    } else if (trail) {
      raw = raw.slice(0, -trail.length)
    }
    const href = safeUrl(raw)
    if (!href) continue
    if (match.index > at) parts.push({ text: text.slice(at, match.index) })
    // International lookalike hosts ("аpple.com" with a Cyrillic а) are shown in their real,
    // encoded form (xn--…), so a disguised address can't pass for a familiar one.
    const disguised = new URL(href).hostname.split('.').some((label) => label.startsWith('xn--'))
    parts.push({ text: disguised ? href : raw, href })
    at = match.index + raw.length
  }
  if (at < text.length) parts.push({ text: text.slice(at) })
  return parts
}
