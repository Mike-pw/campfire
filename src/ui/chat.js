import { MAX_TEXT, SEND_INTERVAL_MS } from '../config.js'
import { makePost } from '../feed.js'
import { el } from './dom.js'

const hhmm = (ts) => new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
const chars = (s) => [...s].length

// 1:1 chat. `getTimeline()` returns the merged posts; `refresh` is called by main.js whenever
// something changes (new post, presence). User text only ever goes through textContent.
export function renderChat(root, { me, friend, getTimeline, isOnline, onSend, onInfo, onBack }) {
  const status = el('p', { class: 'muted small' })
  const list = el('ol', { class: 'timeline', 'aria-live': 'polite' })
  const caughtUp = el('p', { class: 'muted small caught-up', text: "You're all caught up." })
  const scroller = el('div', { class: 'scroller' }, list, caughtUp)
  const input = el('textarea', {
    id: 'composer',
    rows: '2',
    maxlength: String(MAX_TEXT * 2), // real limit is characters, checked below
    placeholder: 'Message',
    'aria-label': `Message ${friend.name}`,
  })
  const counter = el('span', { class: 'muted small', text: `0/${MAX_TEXT}` })
  const note = el('span', { class: 'error small', role: 'alert' })
  const sendBtn = el('button', { class: 'btn', type: 'submit', text: 'Send' })
  const form = el(
    'form',
    { class: 'composer' },
    input,
    el('div', { class: 'composer-row' }, counter, note, sendBtn),
  )

  let lastSent = 0
  let shown = -1

  const atBottom = () => scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight < 40

  const refresh = () => {
    status.textContent = isOnline() ? `${friend.name} is here` : `${friend.name} is away`
    const posts = getTimeline()
    if (posts.length === shown) return
    const stick = shown === -1 || atBottom() // auto-scroll only if already at the bottom
    shown = posts.length
    list.replaceChildren(
      ...posts.map((p) => {
        const mine = p.userId === me.userId
        return el(
          'li',
          { class: mine ? 'msg mine' : 'msg' },
          el('p', {
            class: 'meta muted small',
            text: `${mine ? 'You' : friend.name} · ${hhmm(p.ts)}`,
          }),
          el('p', { class: 'body', text: p.body }),
        )
      }),
    )
    caughtUp.hidden = posts.length === 0
    if (stick) scroller.scrollTop = scroller.scrollHeight
  }

  const send = async () => {
    note.textContent = ''
    if (Date.now() - lastSent < SEND_INTERVAL_MS) {
      note.textContent = 'One message a second.'
      return
    }
    let post
    try {
      post = makePost(input.value, Date.now())
    } catch (err) {
      if (err.message === 'Message too long') note.textContent = `Max ${MAX_TEXT} characters.`
      return
    }
    lastSent = Date.now()
    sendBtn.disabled = true
    try {
      await onSend(post) // allowed while the friend is away: it syncs when they come back
      input.value = ''
      counter.textContent = `0/${MAX_TEXT}`
      scroller.scrollTop = scroller.scrollHeight
    } catch {
      note.textContent = "Couldn't send. Try again."
    } finally {
      sendBtn.disabled = false
      input.focus()
    }
  }

  input.addEventListener('input', () => {
    const n = chars(input.value.trim())
    counter.textContent = `${n}/${MAX_TEXT}`
    counter.className = n > MAX_TEXT ? 'error small' : 'muted small'
  })
  // Enter sends, Shift+Enter makes a new line.
  input.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) {
      event.preventDefault()
      send()
    }
  })
  form.addEventListener('submit', (event) => {
    event.preventDefault()
    send()
  })

  root.replaceChildren(
    el(
      'header',
      { class: 'chat-head' },
      el('button', { class: 'link', type: 'button', text: '← Back', onclick: onBack }),
      el(
        'div',
        {},
        el(
          'p',
          { class: 'name' },
          friend.name,
          el('button', {
            class: 'info',
            type: 'button',
            text: 'ⓘ',
            'aria-label': `About ${friend.name}: verify, rename, remove`,
            onclick: onInfo,
          }),
        ),
        status,
      ),
    ),
    scroller,
    form,
  )
  refresh()
  input.focus()
  return refresh
}
