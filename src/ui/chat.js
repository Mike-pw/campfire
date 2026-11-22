import { MAX_TEXT, SEND_INTERVAL_MS } from '../config.js'
import { makePost } from '../feed.js'
import { appBar, avatar, composerBar, el, iconButton, richText } from './dom.js'

const hhmm = (ts) => new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
const chars = (s) => [...s].length
const GROUP_GAP_MS = 5 * 60 * 1000 // same sender within 5 min = one cluster of bubbles

function dayLabel(ts, now = Date.now()) {
  const d = new Date(ts)
  const today = new Date(now)
  const yesterday = new Date(now - 24 * 60 * 60 * 1000)
  if (d.toDateString() === today.toDateString()) return 'Today'
  if (d.toDateString() === yesterday.toDateString()) return 'Yesterday'
  return d.toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'long' })
}

// 1:1 chat. `getTimeline()` returns the merged posts; `refresh` is called by main.js whenever
// something changes (new post, a friend's 'got'). User text only ever goes through textContent.
// No online status, no read receipts, no typing: only whether your message reached their phone.
export function renderChat(
  root,
  { me, friend, getTimeline, getDelivered, onSend, onInfo, onBack },
) {
  const list = el('ol', { class: 'bubbles', 'aria-live': 'polite' })
  const empty = el('p', {
    class: 'chat-empty',
    text: `Say hi. Messages go straight to ${friend.name}'s phone and are kept only on your two devices.`,
  })
  const scroller = el('div', { class: 'messages' }, empty, list)
  const box = composerBar({
    id: 'composer',
    placeholder: 'Message',
    label: `Message ${friend.name}`,
    onSend: () => send(),
  })

  let lastSent = 0
  let shown = -1
  let shownStatus = ''

  const atBottom = () => scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight < 60

  const refresh = () => {
    const posts = getTimeline()
    // "Sending…" / "Delivered" under your newest message, if it's the last thing said.
    const last = posts.at(-1)
    const state =
      last && last.userId === me.userId
        ? last.ts <= getDelivered()
          ? 'Delivered'
          : 'Sending…'
        : ''
    if (posts.length === shown && state === shownStatus) return
    shownStatus = state
    const stick = shown === -1 || atBottom() // auto-scroll only if already at the bottom
    shown = posts.length
    const items = []
    let prev = null
    for (const p of posts) {
      if (!prev || dayLabel(prev.ts) !== dayLabel(p.ts)) {
        items.push(el('li', { class: 'day' }, el('span', { text: dayLabel(p.ts) })))
        prev = null
      }
      const mine = p.userId === me.userId
      const joined = prev && prev.userId === p.userId && p.ts - prev.ts < GROUP_GAP_MS
      items.push(
        el(
          'li',
          { class: `bubble ${mine ? 'mine' : 'theirs'}${joined ? ' joined' : ''}` },
          richText('span', { class: 'bubble-text' }, p.body),
          el('span', { class: 'bubble-time', text: hhmm(p.ts) }),
        ),
      )
      prev = p
    }
    if (state) items.push(el('li', { class: 'delivery', text: state }))
    list.replaceChildren(...items)
    empty.hidden = posts.length > 0
    if (stick) scroller.scrollTop = scroller.scrollHeight
  }

  const send = async () => {
    box.note.textContent = ''
    if (Date.now() - lastSent < SEND_INTERVAL_MS) return
    let post
    try {
      post = makePost(box.input.value, Date.now())
    } catch (err) {
      if (err.message === 'Message too long') box.note.textContent = `Max ${MAX_TEXT} characters.`
      return
    }
    lastSent = Date.now()
    box.send.disabled = true
    try {
      await onSend(post) // allowed while the friend is away: it syncs when they come back
      box.input.value = ''
      box.grow()
      scroller.scrollTop = scroller.scrollHeight
    } catch {
      box.note.textContent = navigator.onLine
        ? "Couldn't light that message. Try again in a moment."
        : "You're offline. Try again when you're back online."
    } finally {
      box.send.disabled = false
      box.input.focus()
    }
  }

  // Character count only appears near the limit.
  box.input.addEventListener('input', () => {
    const n = chars(box.input.value.trim())
    box.note.textContent = n > MAX_TEXT - 50 ? `${n}/${MAX_TEXT}` : ''
    box.note.classList.toggle('over', n > MAX_TEXT)
  })

  root.replaceChildren(
    el(
      'div',
      { class: 'chat-screen' },
      appBar({
        title: friend.name,
        onBack,
        lead: avatar(friend.name, friend.userId ?? friend.name),
        actions: [iconButton('info', `About ${friend.name}: verify, rename, remove`, onInfo)],
      }),
      scroller,
      box.form,
    ),
  )
  refresh()
  return refresh
}
