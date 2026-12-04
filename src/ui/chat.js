import { MAX_TEXT, SEND_INTERVAL_MS } from '../config.js'
import { REACTIONS } from '../kinds.js'
import { appBar, avatar, composerBar, el, iconButton, richText, sheet } from './dom.js'
import { planRow } from './plans.js'
import { chipRow } from './chipin.js'
import { findRow } from './findday.js'
import { listRow } from './lists.js'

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

// 1:1 chat. `getTimeline()` returns what to show (kinds.js conversation()); `refresh` is called
// by main.js whenever something changes. User text only ever goes through textContent.
// No online status, no read receipts, no typing: only whether your message reached their phone.
// Tap a message: Reply, React, Copy, and for your own: Edit, Unsend.
export function renderChat(
  root,
  {
    me,
    friend,
    getTimeline,
    getDelivered,
    onSend,
    onReply,
    onEdit,
    onUnsend,
    onReact,
    getPlans = () => [],
    onOpenPlan,
    onNewPlan,
    getLists = () => [],
    getFinds = () => [],
    onOpenFind,
    getChips = () => [],
    onOpenChip,
    onOpenList,
    onNewList,
    onInfo,
    moved = '', // 'moved' to a new phone, or a move 'disputed' by their old one (8b)
    onMovedSeen,
    getHeld = () => [], // moves to a new phone I'm holding for them: [{ to, words, until }]
    onSwitchMove,
    onBack,
  },
) {
  const list = el('ol', { class: 'bubbles', 'aria-live': 'polite' })
  const empty = el('p', {
    class: 'chat-empty',
    text: `Say hi. Messages go straight to ${friend.name}'s phone and are kept only on your two devices.`,
  })
  const scroller = el('div', { class: 'messages' }, empty, list)
  // Upcoming plans and shared lists in this chat, pinned under the header.
  const plansStrip = el('ul', { class: 'list plans-strip', 'aria-label': 'Plans and notes' })
  const box = composerBar({
    id: 'composer',
    placeholder: 'Message',
    label: `Message ${friend.name}`,
    onSend: () => send(),
  })
  // Replying to / editing a message: a small bar above the box, with a way out.
  const contextText = el('span', { class: 'compose-context-text' })
  const context = el(
    'div',
    { class: 'compose-context', hidden: '' },
    contextText,
    el('button', {
      class: 'link',
      type: 'button',
      text: 'Cancel',
      onclick: () => setMode(null),
    }),
  )
  box.form.prepend(context)
  // "+": make something to share here: a plan or a shared list.
  box.form.querySelector('.composer-row').prepend(
    el('button', {
      class: 'icon-btn at-btn',
      type: 'button',
      'aria-label': 'Share a plan or a note',
      text: '+',
      onclick: () =>
        sheet([
          {
            text: 'Plan…',
            hint: "Let's meet, come by, find a day, special day",
            onclick: () =>
              sheet([
                { text: "Let's meet", hint: 'A day, a time, a place', onclick: onNewPlan },
                {
                  text: 'Come by',
                  hint: 'Happening now',
                  onclick: () => onNewPlan('comeby'),
                },
                {
                  text: 'Find a day',
                  hint: 'You both mark which days work',
                  onclick: () => onNewPlan('find'),
                },
                {
                  text: 'Special day',
                  hint: 'Birthdays, anniversaries: every year',
                  onclick: () => onNewPlan('special'),
                },
              ]),
          },
          {
            text: 'Note',
            hint: 'Anything to write down together',
            onclick: () => onNewList(false),
          },
          {
            text: 'List',
            hint: 'Groceries, to-dos, who brings what',
            onclick: () => onNewList(true),
          },
          {
            text: 'Chip in',
            hint: 'Put money toward something together',
            onclick: () => onNewPlan('chip'),
          },
        ]),
    }),
  )

  let lastSent = 0
  let shownSig = ''
  let mode = null // null | { reply: item } | { edit: item }

  const nameOf = (userId) => (userId === me.userId ? 'You' : friend.name)
  const clip = (t, n = 80) => (t.length > n ? `${t.slice(0, n)}…` : t)

  function setMode(next) {
    const wasEditing = Boolean(mode?.edit)
    mode = next
    context.hidden = !mode
    if (mode?.reply)
      contextText.textContent = `Replying to ${nameOf(mode.reply.userId)}: ${clip(mode.reply.text)}`
    if (mode?.edit) {
      contextText.textContent = 'Editing your message'
      box.input.value = mode.edit.text
      box.grow()
    }
    if (!mode && wasEditing) {
      box.input.value = '' // cancelling an edit drops the half-edited text
      box.grow()
    }
    box.input.focus()
  }

  const atBottom = () => scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight < 60

  function actions(item) {
    const mine = item.userId === me.userId
    const myReaction = item.reactions.find((r) => r.mine)?.emoji
    sheet([
      { text: 'Reply', onclick: () => setMode({ reply: item }) },
      {
        text: 'React',
        onclick: () =>
          sheet([
            ...REACTIONS.map((emoji) => ({
              text: emoji === myReaction ? `${emoji}  (yours)` : emoji,
              onclick: () => onReact(item.key, emoji).catch(() => {}),
            })),
            ...(myReaction
              ? [
                  {
                    text: 'Remove my reaction',
                    onclick: () => onReact(item.key, '').catch(() => {}),
                  },
                ]
              : []),
          ]),
      },
      {
        text: 'Copy text',
        onclick: () => navigator.clipboard?.writeText(item.text).catch(() => {}),
      },
      ...(mine
        ? [
            { text: 'Edit', onclick: () => setMode({ edit: item }) },
            {
              text: 'Unsend',
              hint: `Removes it from ${friend.name}'s phone too, as soon as it syncs`,
              onclick: () =>
                sheet([
                  {
                    text: 'Unsend for everyone',
                    hint: "Can't undo what they've already seen",
                    onclick: () => onUnsend(item.key).catch(() => {}),
                  },
                ]),
            },
          ]
        : []),
    ])
  }

  function bubble(item, joined) {
    const mine = item.userId === me.userId
    const node = el(
      'li',
      {
        class: `bubble ${mine ? 'mine' : 'theirs'}${joined ? ' joined' : ''}`,
        tabindex: '0',
        role: 'button',
        'aria-label': `${nameOf(item.userId)}: ${item.text}. Message options`,
      },
      item.quote
        ? el('span', {
            class: 'bubble-quote',
            text: item.quote.gone
              ? "Original message isn't here"
              : `${nameOf(item.quote.userId)}: ${clip(item.quote.text)}`,
          })
        : '',
      richText('span', { class: 'bubble-text' }, item.text),
      el('span', {
        class: 'bubble-time',
        text: `${item.edited ? 'edited · ' : ''}${hhmm(item.ts)}`,
      }),
      item.reactions.length
        ? el(
            'span',
            { class: 'bubble-reacts' },
            ...item.reactions.map((r) =>
              el('span', {
                class: `react${r.mine ? ' mine' : ''}`,
                text: r.count > 1 ? `${r.emoji} ${r.count}` : r.emoji,
              }),
            ),
          )
        : '',
    )
    node.addEventListener('click', (event) => {
      if (event.target.closest('a')) return // links open, they don't open the menu
      actions(item)
    })
    node.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault()
        actions(item)
      }
    })
    return node
  }

  let plansSig = ''
  // "Sam says they moved to a new phone": held for a few days, or switched when you compare words.
  const heldCard = el('div', { class: 'card invite', hidden: '' })
  let heldSig = ''
  const showHeld = () => {
    const claims = getHeld()
    const sig = JSON.stringify(claims)
    if (sig === heldSig) return
    heldSig = sig
    heldCard.hidden = !claims.length
    if (!claims.length) return heldCard.replaceChildren()
    const day = (ts) => new Date(ts).toLocaleDateString(undefined, { weekday: 'long' })
    const one = claims.length === 1
    heldCard.replaceChildren(
      el(
        'p',
        {},
        el('strong', {
          text: one
            ? `${friend.name} says they moved to a new phone`
            : `${claims.length} new phones say they’re ${friend.name}`,
        }),
      ),
      el('p', {
        class: 'muted small',
        text: one
          ? `In case it wasn’t them, messages keep going to their old phone until ${day(claims[0].until)}. Together now? Compare words to switch right away.`
          : 'Only one can be them. Messages keep going to their old phone until you compare words in person.',
      }),
      ...claims.map((c) =>
        el(
          'div',
          { class: 'held-claim' },
          el(
            'p',
            { class: 'small' },
            'New phone’s words: ',
            el('strong', { text: c.words || '…' }),
          ),
          el('button', {
            class: 'btn btn-small',
            type: 'button',
            text: 'Their phone shows these: switch now',
            onclick: () => onSwitchMove?.(c.to),
          }),
        ),
      ),
    )
  }

  const refresh = () => {
    showHeld()
    const plans = getPlans()
    const lists = getLists()
    const finds = getFinds().filter((f) => f.chosen === null && !f.closed)
    const chips = getChips().filter((c) => !c.closed)
    const ps = JSON.stringify([
      chips.map((c) => [c.key, c.title, c.total]),
      finds.map((f) => [f.key, f.title, f.best]),
      plans.map((p) => [p.key, p.title, p.start, p.cancelled, p.answers]),
      lists.map((l) => [l.key, l.title, l.items]),
    ])
    if (ps !== plansSig) {
      plansSig = ps
      plansStrip.replaceChildren(
        ...finds.map((f) => findRow(f, onOpenFind)),
        ...chips.map((c) => chipRow(c, onOpenChip)),
        ...plans.map((p) => planRow(p, onOpenPlan)),
        ...lists.map((l) => listRow(l, onOpenList)),
      )
      plansStrip.hidden = finds.length + chips.length + plans.length + lists.length === 0
    }
    const items = getTimeline()
    // "Sending…" / "Delivered" under your newest message, if it's the last thing said.
    const last = items.at(-1)
    const state =
      last && last.userId === me.userId
        ? last.ts <= getDelivered()
          ? 'Delivered'
          : 'Sending…'
        : ''
    const sig = JSON.stringify([items.map((i) => [i.key, i.text, i.edited, i.reactions]), state])
    if (sig === shownSig) return
    const stick = !shownSig || atBottom() // auto-scroll only if already at the bottom
    shownSig = sig
    const nodes = []
    let prev = null
    for (const item of items) {
      if (!prev || dayLabel(prev.ts) !== dayLabel(item.ts)) {
        nodes.push(el('li', { class: 'day' }, el('span', { text: dayLabel(item.ts) })))
        prev = null
      }
      const joined = prev && prev.userId === item.userId && item.ts - prev.ts < GROUP_GAP_MS
      nodes.push(bubble(item, joined))
      prev = item
    }
    if (state) nodes.push(el('li', { class: 'delivery', text: state }))
    list.replaceChildren(...nodes)
    empty.hidden = items.length > 0
    if (stick) scroller.scrollTop = scroller.scrollHeight
  }

  const send = async () => {
    box.note.textContent = ''
    if (Date.now() - lastSent < SEND_INTERVAL_MS) return
    const text = box.input.value
    if (!text.trim()) return
    if (chars(text.trim()) > MAX_TEXT) {
      box.note.textContent = `Max ${MAX_TEXT} characters.`
      return
    }
    lastSent = Date.now()
    box.send.disabled = true
    try {
      if (mode?.edit) await onEdit(mode.edit.key, text)
      else if (mode?.reply) await onReply(mode.reply.key, text)
      else await onSend(text) // allowed while the friend is away: it syncs when they come back
      box.input.value = ''
      box.grow()
      mode = null
      context.hidden = true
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
      moved
        ? el(
            'div',
            { class: 'card invite' },
            el(
              'p',
              {},
              el('strong', {
                text:
                  moved === 'disputed'
                    ? `${friend.name}’s old phone says that move wasn’t them`
                    : `${friend.name} moved to a new phone`,
              }),
            ),
            el('p', {
              class: 'muted small',
              text:
                moved === 'disputed'
                  ? 'So this chat stays with their old phone. Check with them when you next meet.'
                  : 'Their words have changed. Compare them when you next meet (tap ⓘ to see them).',
            }),
            el(
              'div',
              { class: 'invite-actions' },
              el('button', { class: 'link', type: 'button', text: 'Got it', onclick: onMovedSeen }),
            ),
          )
        : '',
      heldCard,
      plansStrip,
      scroller,
      box.form,
    ),
  )
  refresh()
  return refresh
}
