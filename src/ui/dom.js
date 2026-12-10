// Minimal element builder. Text is only ever set via textContent / text nodes, never as HTML,
// so user data can't become markup. Attribute names come from our own code, never from data.
import { splitLinks } from '../links.js'
import { SEND_INTERVAL_MS } from '../config.js'
import { TAG_RE } from '../kinds.js'

export function el(tag, props = {}, ...children) {
  const node = document.createElement(tag)
  for (const [key, value] of Object.entries(props)) {
    if (key === 'class') node.className = value
    else if (key === 'text') node.textContent = value
    else if (key.startsWith('on')) node.addEventListener(key.slice(2), value)
    else node.setAttribute(key, value)
  }
  node.append(...children) // strings become text nodes
  return node
}

// Message text with tappable links (see links.js for the rules). Built from text nodes and
// <a> elements only, never HTML. Links open in the browser and send no referrer.
// `onTag(tag)`: also make #tags tappable (notes), as small buttons.
export function richText(tag, props, text, { onTag = null } = {}) {
  const node = el(tag, props)
  for (const part of splitLinks(text)) {
    if (!part.href) {
      if (onTag) appendTags(node, part.text, onTag)
      else node.append(part.text)
      continue
    }
    const a = el('a', {
      href: part.href,
      target: '_blank',
      rel: 'noopener noreferrer nofollow',
      referrerpolicy: 'no-referrer',
      class: 'msg-link',
      text: part.text,
    })
    a.addEventListener('click', (event) => {
      event.stopPropagation() // not the row's own click
      event.preventDefault()
      leavingCampfire(part.href)
    })
    node.append(a)
  }
  return node
}

function appendTags(node, text, onTag) {
  let at = 0
  for (const m of text.matchAll(TAG_RE)) {
    const start = m.index + m[1].length
    node.append(text.slice(at, start))
    const name = m[2].toLowerCase()
    const b = el('button', { class: 'tag-chip', type: 'button', text: `#${m[2]}` })
    b.addEventListener('click', (event) => {
      event.stopPropagation() // not the row's own click
      onTag(name)
    })
    node.append(b)
    at = start + 1 + m[2].length
  }
  node.append(text.slice(at))
}

// "Leaving Campfire": before any link opens, show where it really goes (the site in bold; any
// look-alike characters already appear encoded, e.g. xn--…), then Cancel or Open.
export function leavingCampfire(href) {
  let url
  try {
    url = new URL(href)
  } catch {
    return
  }
  const close = () => dismiss(overlay)
  const open = el('a', {
    class: 'btn',
    href: url.href,
    target: '_blank',
    rel: 'noopener noreferrer nofollow',
    referrerpolicy: 'no-referrer',
    text: 'Open',
    onclick: () => setTimeout(close, 0),
  })
  const overlay = el(
    'div',
    { class: 'sheet-overlay', onclick: (e) => e.target === overlay && close() },
    el(
      'div',
      {
        class: 'sheet leave-card',
        role: 'dialog',
        'aria-modal': 'true',
        'aria-label': 'Leaving Campfire',
      },
      el('p', { class: 'sheet-title', text: 'Leaving Campfire' }),
      el(
        'p',
        { class: 'leave-site' },
        'You’re opening a link to ',
        el('strong', { text: url.hostname }),
      ),
      el('p', { class: 'leave-url', text: url.href }),
      el(
        'div',
        { class: 'leave-actions' },
        el('button', { class: 'btn btn-quiet', type: 'button', text: 'Cancel', onclick: close }),
        open,
      ),
    ),
  )
  document.body.append(overlay)
  open.focus()
}

// ---- Icons: inline SVG built with DOM calls (no HTML strings; paths are constants) ---------
const PATHS = {
  back: 'M20 11H7.83l5.59-5.59L12 4l-8 8 8 8 1.41-1.41L7.83 13H20v-2z',
  send: 'M2.01 21 23 12 2.01 3 2 10l15 2-15 2z',
  plus: 'M19 13h-6v6h-2v-6H5v-2h6V5h2v6h6v2z',
  info: 'M11 7h2v2h-2zm0 4h2v6h-2zm1-9C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 18c-4.41 0-8-3.59-8-8s3.59-8 8-8 8 3.59 8 8-3.59 8-8 8z',
  settings:
    'M19.14 12.94c.04-.3.06-.61.06-.94 0-.32-.02-.64-.07-.94l2.03-1.58a.49.49 0 0 0 .12-.61l-1.92-3.32a.49.49 0 0 0-.59-.22l-2.39.96c-.5-.38-1.03-.7-1.62-.94l-.36-2.54a.48.48 0 0 0-.48-.41h-3.84a.47.47 0 0 0-.47.41l-.36 2.54c-.59.24-1.13.57-1.62.94l-2.39-.96a.48.48 0 0 0-.59.22L2.74 8.87a.47.47 0 0 0 .12.61l2.03 1.58c-.05.3-.09.63-.09.94s.02.64.07.94l-2.03 1.58a.49.49 0 0 0-.12.61l1.92 3.32c.12.22.37.29.59.22l2.39-.96c.5.38 1.03.7 1.62.94l.36 2.54c.05.24.24.41.48.41h3.84c.24 0 .44-.17.47-.41l.36-2.54c.59-.24 1.13-.56 1.62-.94l2.39.96c.22.08.47 0 .59-.22l1.92-3.32c.12-.22.07-.47-.12-.61l-2.01-1.58zM12 15.6A3.6 3.6 0 1 1 12 8.4a3.6 3.6 0 0 1 0 7.2z',
  up: 'M4 14h4v6h8v-6h4l-8-9z',
  group:
    'M16 11c1.66 0 2.99-1.34 2.99-3S17.66 5 16 5c-1.66 0-3 1.34-3 3s1.34 3 3 3zm-8 0c1.66 0 2.99-1.34 2.99-3S9.66 5 8 5C6.34 5 5 6.34 5 8s1.34 3 3 3zm0 2c-2.33 0-7 1.17-7 3.5V19h14v-2.5c0-2.33-4.67-3.5-7-3.5zm8 0c-.29 0-.62.02-.97.05 1.16.84 1.97 1.97 1.97 3.45V19h6v-2.5c0-2.33-4.67-3.5-7-3.5z',
  search:
    'M15.5 14h-.79l-.28-.27A6.47 6.47 0 0 0 16 9.5 6.5 6.5 0 1 0 9.5 16c1.61 0 3.09-.59 4.23-1.57l.27.28v.79l5 4.99L20.49 19l-4.99-5zm-6 0C7.01 14 5 11.99 5 9.5S7.01 5 9.5 5 14 7.01 14 9.5 11.99 14 9.5 14z',
  down: 'M4 10h4V4h8v6h4l-8 9z',
  comment:
    'M21.99 4c0-1.1-.89-2-1.99-2H4c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h14l4 4-.01-18zM18 14H6v-2h12v2zm0-3H6V9h12v2zm0-3H6V6h12v2z',
}
const SVG = 'http://www.w3.org/2000/svg'

export function icon(name) {
  const svg = document.createElementNS(SVG, 'svg')
  svg.setAttribute('viewBox', '0 0 24 24')
  svg.setAttribute('aria-hidden', 'true')
  svg.setAttribute('class', 'icon')
  const path = document.createElementNS(SVG, 'path')
  path.setAttribute('d', PATHS[name])
  path.setAttribute('fill', 'currentColor')
  svg.append(path)
  return svg
}

export const iconButton = (name, label, onclick, extra = '') =>
  el(
    'button',
    { class: `icon-btn ${extra}`.trim(), type: 'button', 'aria-label': label, onclick },
    icon(name),
  )

// ---- Layout pieces shared by every screen --------------------------------------------------

// Top bar: [←] [avatar] Title / subtitle ............ [actions]
// `subtitle` may be a string or an element (so a screen can update it live).
export function appBar({ title, subtitle = '', onBack, lead = null, actions = [] }) {
  const sub =
    typeof subtitle === 'string' ? el('p', { class: 'appbar-sub', text: subtitle }) : subtitle
  if (sub) sub.classList.add('appbar-sub')
  // Main buttons (Create, Save, Share…) live at the bottom, in reach of a thumb; icons stay up top.
  const main = actions.filter((a) => a?.classList?.contains('btn'))
  return el(
    'header',
    { class: main.length ? 'appbar has-bottom' : 'appbar' },
    onBack ? iconButton('back', 'Back', onBack) : '',
    lead ?? '',
    el('div', { class: 'appbar-titles' }, el('h1', { class: 'appbar-title', text: title }), sub),
    ...actions.filter((a) => !main.includes(a)),
    main.length ? el('div', { class: 'bottom-bar' }, ...main) : '',
  )
}

// Scrollable content area under the top bar.
export const page = (...children) => el('div', { class: 'page' }, ...children)

// Round initial, coloured per person (stable), with an optional "here" dot.
const HUES = ['#e07a3f', '#c9a227', '#5f9e6e', '#4f8fb8', '#9a6fb0', '#c0566b', '#7c8a3a']
// Faces (CAMPFIRE_V1.md 5.4 `profile`): main.js tells avatars which emoji + colour each person
// chose. Without one, an avatar shows the name's initial on a colour derived from the key.
let faceOf = () => null
export const setFaceLookup = (fn) => (faceOf = fn)

export function avatar(
  name,
  key = name,
  { square = false, small = false, group = false, face } = {},
) {
  let h = 0
  for (const ch of String(key)) h = (h * 31 + ch.codePointAt(0)) >>> 0
  const chosen = face ?? faceOf(key)
  const initial = ([...String(name).trim()][0] ?? '?').toUpperCase()
  const node = el('span', {
    class: `avatar${square || group ? ' square' : ''}${small ? ' small' : ''}${chosen ? ' emoji' : ''}`,
    'data-hue': String(h % HUES.length),
    ...(chosen ? { 'data-color': String(chosen.color) } : {}),
    'aria-hidden': 'true',
    text: chosen ? chosen.emoji : initial,
  })
  // Groups carry a small "people" badge, so a group never looks like a person.
  if (group) node.append(el('span', { class: 'avatar-badge' }, icon('group')))
  return node
}

// Short time for lists: 14:05 today, "Mon" this week, else "12 Nov".
export function shortTime(ts, now = Date.now()) {
  const d = new Date(ts)
  const today = new Date(now)
  if (d.toDateString() === today.toDateString()) {
    return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
  }
  if (now - ts < 6 * 24 * 60 * 60 * 1000) return d.toLocaleDateString([], { weekday: 'short' })
  return d.toLocaleDateString([], { day: 'numeric', month: 'short' })
}

// A full-width tappable row (lists of chats, members, settings).
export function row({ lead, title, subtitle, meta, unread = false, onclick, label }) {
  const props = { class: unread ? 'row unread' : 'row' }
  if (onclick) {
    Object.assign(props, {
      role: 'button',
      tabindex: '0',
      onclick,
      onkeydown: (e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), onclick()),
    })
  }
  if (label) props['aria-label'] = label
  return el(
    'li',
    props,
    lead ?? '',
    el(
      'div',
      { class: 'row-main' },
      el('p', { class: 'row-title', text: title }),
      subtitle ? el('p', { class: 'row-sub', text: subtitle }) : '',
    ),
    meta || unread
      ? el(
          'div',
          { class: 'row-meta' },
          meta ? el('span', { text: meta }) : '',
          unread ? el('span', { class: 'unread-dot', 'aria-hidden': 'true' }) : '',
        )
      : '',
  )
}

// Floating "+" button, bottom-right.
export const fab = (label, onclick) =>
  el('button', { class: 'fab', type: 'button', 'aria-label': label, onclick }, icon('plus'))

// Bottom sheet with a list of choices; tap outside or Cancel to close.
// `title`: a question above the choices; `cancel`: what the last button says.
// A screen's main buttons, pinned to the bottom (inside a form they still submit it).
export const bottomBar = (...buttons) =>
  el(
    'div',
    { class: `bottom-bar${buttons.filter(Boolean).length > 1 ? ' stacked' : ''}` },
    ...buttons,
  )

// A gentle fade for what just changed (screens, tabs). Nothing when the phone asks for less
// motion.
export function fadeIn(node, ms = 160) {
  if (!node?.animate || matchMedia('(prefers-reduced-motion: reduce)').matches) return
  node.animate([{ opacity: 0 }, { opacity: 1 }], { duration: ms, easing: 'ease-out' })
}

// Closing an overlay: out of reach at once (inert, hidden from screen readers), faded, then gone.
export function dismiss(overlay) {
  if (!overlay.isConnected || overlay.classList.contains('closing')) return
  overlay.inert = true
  overlay.setAttribute('aria-hidden', 'true')
  overlay.classList.add('closing')
  setTimeout(() => overlay.remove(), 160)
}

export function sheet(choices, { title = '', cancel = 'Cancel' } = {}) {
  const close = () => dismiss(overlay)
  const overlay = el(
    'div',
    { class: 'sheet-overlay', onclick: (e) => e.target === overlay && close() },
    el(
      'div',
      { class: 'sheet', role: 'dialog', 'aria-modal': 'true' },
      title ? el('p', { class: 'sheet-title', text: title }) : '',
      ...choices.map(({ text, hint, onclick }) =>
        el(
          'button',
          { class: 'sheet-item', type: 'button', onclick: () => (close(), onclick()) },
          el('span', { class: 'sheet-text', text }),
          hint ? el('span', { class: 'sheet-hint', text: hint }) : '',
        ),
      ),
      el('button', { class: 'sheet-item cancel', type: 'button', text: cancel, onclick: close }),
    ),
  )
  document.body.append(overlay)
  overlay.querySelector('button')?.focus()
}

// Message box pinned to the bottom: auto-growing text + round send button.
// At most one message a second (SEND_INTERVAL_MS): a quick second tap waits out the rest of the
// second instead of being dropped.
export async function paced(lastSent) {
  const wait = lastSent + SEND_INTERVAL_MS - Date.now()
  if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait))
}

export function composerBar({ id, placeholder, label, onSend }) {
  const input = el('textarea', { id, rows: '1', placeholder, 'aria-label': label })
  const send = el(
    'button',
    { class: 'send-btn', type: 'submit', 'aria-label': 'Send' },
    icon('send'),
  )
  const note = el('p', { class: 'composer-note', role: 'alert' })
  const form = el(
    'form',
    { class: 'composer-bar' },
    note,
    el('div', { class: 'composer-row' }, input, send),
  )
  const grow = () => {
    input.style.height = 'auto'
    input.style.height = `${Math.min(input.scrollHeight, 140)}px`
  }
  input.addEventListener('input', grow)
  input.addEventListener('keydown', (event) => {
    // Enter sends on desktop; on phones the keyboard's return key adds a line (familiar).
    if (
      event.key === 'Enter' &&
      !event.shiftKey &&
      !event.isComposing &&
      matchMedia('(pointer: fine)').matches
    ) {
      event.preventDefault()
      form.requestSubmit()
    }
  })
  form.addEventListener('submit', (event) => {
    event.preventDefault()
    onSend()
  })
  return { form, input, send, note, grow }
}
