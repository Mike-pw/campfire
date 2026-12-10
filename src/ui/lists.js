// Notes (CAMPFIRE_V1.md 5.4 `list` / `items` / `ntype` / `norder`), like Google Keep: a note is
// Text (plain lines) or List (every line a checkbox anyone can tick; done lines sink). Anyone in
// the chat or group adds lines, drags them into order (grip on the left) or swipes one left to
// remove it (with Undo). You can edit your own lines; the note's maker picks Text or List.
import { HEADING_PREFIX, SUB_PREFIX, TODO_PREFIX, dayKey, settleOrder, tagsOf } from '../kinds.js'
import { appBar, el, page, richText, row, sheet } from './dom.js'

// "today", "tomorrow", or "Fri 15 Jan" for a "YYYY-MM-DD" day.
export function dueLabel(day, now = Date.now()) {
  if (day === dayKey(now)) return 'today'
  if (day === dayKey(now + 86_400_000)) return 'tomorrow'
  const [y, m, d] = day.split('-').map(Number)
  return new Date(y, m - 1, d).toLocaleDateString([], {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  })
}

export const ASK = '🙏 '
export const OFFER = '🤝 '

export function listRow(l, onOpen, where = '') {
  if (l.type === 'asks') {
    const open = l.items.filter((i) => i.state !== 'done')
    const asks = open.filter((i) => i.body.startsWith(ASK)).length
    return row({
      lead: el('span', { class: 'plan-icon', 'aria-hidden': 'true', text: '🤝' }),
      title: l.title,
      subtitle: [
        where,
        `${asks} ${asks === 1 ? 'ask' : 'asks'} · ${open.length - asks} ${open.length - asks === 1 ? 'offer' : 'offers'}`,
      ]
        .filter(Boolean)
        .join(' · '),
      label: `Asks and offers: ${l.title}`,
      onclick: () => onOpen(l.key),
    })
  }
  if (l.kept) {
    return row({
      lead: el('span', { class: 'plan-icon', 'aria-hidden': 'true', text: '📚' }),
      title: l.title,
      subtitle: [
        where,
        `${l.items.length} ${l.items.length === 1 ? 'line' : 'lines'}`,
        `kept on ${l.keepers.length} ${l.keepers.length === 1 ? 'phone' : 'phones'}`,
      ]
        .filter(Boolean)
        .join(' · '),
      label: `Library: ${l.title}`,
      onclick: () => onOpen(l.key),
    })
  }
  if (l.type === 'wish') {
    return row({
      lead: el('span', { class: 'plan-icon', 'aria-hidden': 'true', text: '🎁' }),
      title: l.title,
      subtitle: [where, `${l.items.length} ${l.items.length === 1 ? 'wish' : 'wishes'}`]
        .filter(Boolean)
        .join(' · '),
      label: `Wish list: ${l.title}`,
      onclick: () => onOpen(l.key),
    })
  }
  const isList = l.type === 'list'
  const open = l.items.filter((i) => i.state === 'open').length
  const summary = !l.items.length
    ? isList
      ? 'Empty list'
      : 'Empty note'
    : isList
      ? `${open} to do · ${l.items.length - open} done`
      : `${l.items.length} ${l.items.length === 1 ? 'line' : 'lines'}`
  return row({
    lead: el('span', { class: 'plan-icon', 'aria-hidden': 'true', text: isList ? '☑️' : '📝' }),
    title: l.title,
    subtitle: [where, summary].filter(Boolean).join(' · '),
    label: `${isList ? 'List' : 'Note'}: ${l.title}`,
    onclick: () => onOpen(l.key),
  })
}

// `asList`: a List note (checkbox lines) rather than a Text note (plain lines).
export function renderListForm(
  root,
  {
    initial = '',
    editing = Boolean(initial), // renaming an existing note (else: a new one, maybe pre-named)
    asList = false,
    wish = false,
    asks = false,
    kept = false, // a library: the group keeps it, even after people leave
    onCreate,
    onBack,
  },
) {
  const title = el('input', {
    id: 'list-title',
    maxlength: '120',
    autocomplete: 'off',
    placeholder: kept
      ? 'Welding hacks, recipes, how-tos…'
      : asList
        ? 'Groceries, set list, to-dos…'
        : 'Trip ideas, band notes…',
  })
  title.value = initial
  const error = el('p', { class: 'error', role: 'alert' })
  const create = el('button', {
    class: 'btn btn-small',
    type: 'button',
    text: editing ? 'Save' : 'Create',
  })
  create.addEventListener('click', async () => {
    error.textContent = ''
    create.disabled = true
    try {
      await onCreate(title.value)
    } catch (err) {
      error.textContent =
        err.message === 'Title needed' ? 'Give the note a name.' : "Couldn't create it just now."
      create.disabled = false
    }
  })
  root.replaceChildren(
    appBar({
      title: editing
        ? 'Rename'
        : kept
          ? 'New library'
          : asks
            ? 'Asks & offers'
            : wish
              ? 'New wish list'
              : asList
                ? 'New list'
                : 'New note',
      onBack,
      actions: [create],
    }),
    page(
      el(
        'div',
        { class: 'compose-post' },
        el('label', { class: 'field' }, el('span', { text: 'Name' }), title),
        el('p', {
          class: 'section-note',
          text: kept
            ? 'A library the group keeps: links, tips and how-tos, one per line, searchable. Everyone who adds to it agrees the group keeps their lines, even after they leave. Phones that help keep it store it past your message setting.'
            : asks
              ? 'Ask for a hand or a loan, or offer what you can lend or give away. Others reply “I can help” or “I’ll take it”. No points, no keeping score.'
              : wish
                ? 'Add things you’d love (links are fine). Others can mark what they’re getting; you won’t see who until after the day, so it stays a surprise.'
                : asList
                  ? 'Everyone here can add lines and tick them off. Drag to reorder; swipe left to remove.'
                  : 'Everyone here can add lines. Drag to reorder; swipe left to remove.',
        }),
        error,
      ),
    ),
  )
  title.focus()
}

// What was typed or pasted, as note lines: one per line, long paragraphs split at a word so
// each fits (a line holds 200 characters, less a mark like "[ ] - ").
export function splitLines(text, max = 190) {
  const out = []
  for (const para of String(text).split(/\r?\n/)) {
    let rest = para.trim()
    while (rest.length > max) {
      const cut = rest.lastIndexOf(' ', max)
      const at = cut > max / 2 ? cut : max
      out.push(rest.slice(0, at).trim())
      rest = rest.slice(at).trim()
    }
    if (rest) out.push(rest)
  }
  return out
}

export function renderList(
  root,
  {
    me,
    getList,
    nameOf,
    onAdd,
    onMark,
    onEdit,
    onClaim,
    onFlags = null, // (itemKey, { star?, due? }) => Promise: ⭐ and due dates (D7)
    onReorder,
    onType,
    onRename,
    onClose,
    onBack,
    pin = null, // in a group: { isPinned(), onPin(pinned) }
    keep = null, // a library: { isKeeping(), onKeep(on) }
    onSearchTag = null, // (tag) => search every note for "#tag"
    writers = null, // { people() → member ids, onSet(w) }: the maker chooses who may write
    share = null, // { places(), sharedTo(), onShare(to), onStop(to) }: live read-only copies
    linePrefix = '', // added in front of each new line (Memories: "2026: ")
    placeholder = 'Add a line',
  },
) {
  const lines = el('ul', { class: 'list card list-items' })
  const titleEl = el('h2', { class: 'post-title big' })
  // Grows as you type. A paste of several lines (or a long paragraph) becomes several lines.
  const input = el('textarea', {
    id: 'list-add',
    rows: '1',
    maxlength: '4000',
    autocomplete: 'off',
    placeholder,
    'aria-label': placeholder,
  })
  const grow = () => {
    input.style.height = 'auto'
    input.style.height = `${Math.min(input.scrollHeight, 200)}px`
  }
  input.addEventListener('input', grow)
  const isList = () => getList()?.type === 'list'
  // Who may write (2026-12-10): everyone here unless the maker chose otherwise.
  const mayWrite = () => {
    const l = getList()
    return !l?.writers || l.writers.includes(me)
  }
  // A plain note reads like a page: Enter starts a new line in the box (Add saves them all);
  // elsewhere Enter adds the line.
  const isPage = () => {
    const l = getList()
    return l?.type === 'text' && !l.kept
  }
  input.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' || e.isComposing || e.shiftKey) return
    if (isPage() && !(e.ctrlKey || e.metaKey)) return
    e.preventDefault()
    form.requestSubmit()
  })
  const error = el('p', { class: 'error', role: 'alert' })
  const undo = el('div', { class: 'undo-bar', role: 'status', hidden: '' })
  let undoTimer = null
  let editing = null // key of the line being edited (mine, or anyone's where I may write)
  let editingSub = false // …and whether it's a sub-item (kept when saving)
  let subOf = null // adding a sub-item under this line (an item)
  let filterTag = null // showing only lines with this #tag
  const subNote = el('p', { class: 'section-note flush sub-note', hidden: '' })
  const setSubOf = (it) => {
    subOf = it
    subNote.hidden = !it
    subNote.replaceChildren(
      ...(it
        ? [
            `Adding under “${it.body}”. `,
            el('button', {
              class: 'link',
              type: 'button',
              text: 'Cancel',
              onclick: () => (setSubOf(null), input.focus()),
            }),
          ]
        : []),
    )
    input.placeholder = it ? 'Sub-item' : placeholder
  }
  const submit = el('button', { class: 'btn btn-small', type: 'submit', text: 'Add' })
  // Headings (D7): "# " lines that split a list into sections. A toggle beside Add.
  let headingMode = false
  const headingBtn = el('button', {
    class: 'btn btn-small btn-quiet heading-toggle',
    type: 'button',
    'aria-pressed': 'false',
    'aria-label': 'Add as a heading',
    title: 'Add as a heading',
    text: '#',
  })
  const setHeading = (on) => {
    headingMode = on
    headingBtn.setAttribute('aria-pressed', String(on))
    headingBtn.classList.toggle('btn-quiet', !on)
    input.placeholder = on ? 'Heading, like “Kitchen”' : placeholder
  }
  headingBtn.addEventListener('click', () => (setHeading(!headingMode), input.focus()))
  // Asks & offers: each new line is an ask or an offer.
  let side = ASK
  const sideChips = el('div', { class: 'chips', role: 'group', 'aria-label': 'Ask or offer' })
  const drawSides = () =>
    sideChips.replaceChildren(
      ...[
        [ASK, '🙏 Ask'],
        [OFFER, '🤝 Offer'],
      ].map(([v, label]) =>
        el('button', {
          type: 'button',
          class: v === side ? 'chip on' : 'chip',
          'aria-pressed': String(v === side),
          text: label,
          onclick: () => ((side = v), drawSides(), input.focus()),
        }),
      ),
    )
  drawSides()
  const form = el('form', { class: 'list-add' }, headingBtn, input, submit)
  form.addEventListener('submit', async (e) => {
    e.preventDefault()
    error.textContent = ''
    const chunks = splitLines(input.value)
    if (!chunks.length) return
    const text = editing ? chunks.join(' ').slice(0, 196) : chunks[0]
    // List lines keep the to-do mark too, so older phones show them as checkboxes.
    const prefix = getList()?.type === 'asks' ? side : linePrefix
    const line = editing || !prefix || text.startsWith(prefix) ? text : `${prefix}${text}`
    const sub = editing ? editingSub : Boolean(subOf)
    const body = sub && !line.startsWith(SUB_PREFIX) ? `${SUB_PREFIX}${line}` : line
    const full = headingMode
      ? `${HEADING_PREFIX}${text}`
      : isList()
        ? `${TODO_PREFIX}${body}`
        : body
    const shape = (t) => {
      const ln = !prefix || t.startsWith(prefix) ? t : `${prefix}${t}`
      const b = sub && !ln.startsWith(SUB_PREFIX) ? `${SUB_PREFIX}${ln}` : ln
      return headingMode ? `${HEADING_PREFIX}${t}` : isList() ? `${TODO_PREFIX}${b}` : b
    }
    // Ready for the next line straight away; the text comes back only if saving fails.
    const typed = input.value
    const wasEditing = editing
    const under = subOf
    editing = null
    editingSub = false
    // Adding sub-items stays on ("Adding under …") until Cancel, so several go in a row.
    submit.textContent = 'Add'
    setHeading(false)
    input.value = ''
    grow()
    input.focus()
    try {
      if (wasEditing) await onEdit(wasEditing, full)
      else {
        await onAdd(full, under ? { after: under.key } : {})
        // The rest of a paste: plain lines after it (sub-items stay sub-items).
        for (const more of chunks.slice(1)) {
          await onAdd(shape(more), under ? { after: under.key } : {})
        }
      }
    } catch (err) {
      if (!input.value) {
        input.value = typed
        grow()
      }
      error.textContent =
        err.message === 'List full'
          ? "You've added as many lines as one person can (100)."
          : "Couldn't save that just now."
    }
  })
  const pinBtn = pin
    ? el('button', {
        class: 'link',
        type: 'button',
        text: pin.isPinned() ? 'Unpin' : '📌 Pin to the top of the group',
        onclick: () =>
          pin
            .onPin(!pin.isPinned())
            .then(
              () =>
                (pinBtn.textContent = pin.isPinned() ? 'Unpin' : '📌 Pin to the top of the group'),
            )
            .catch(() => {}),
      })
    : ''
  // Checkboxes on or off: a note and a to-do list are the same thing (the author decides).
  const checksBtn = el('button', {
    class: 'chip checks-toggle',
    type: 'button',
    hidden: '',
    'aria-pressed': 'false',
    text: '☑ Checkboxes',
    onclick: () => {
      const l = getList()
      if (l) onType(l.type === 'list' ? 'text' : 'list')
    },
  })
  const more = el('button', {
    class: 'link',
    type: 'button',
    text: 'Note options',
    onclick: () => {
      const l = getList()
      if (!l || l.author !== me) return
      sheet([
        ...(writers && !l.kept
          ? [{ text: 'Who can write', hint: whoWrites(l), onclick: () => pickWriters(l) }]
          : []),
        ...(share
          ? [
              {
                text: 'Share to…',
                hint: `${
                  share.sharedTo().length
                    ? `Shared to ${share.sharedTo().length}: they read it, your changes show`
                    : 'A friend or group reads it; your changes show there too'
                }${l.items.some((it) => it.by !== me) ? '. Only your lines go along' : ''}`,
                onclick: () => pickPlaces(),
              },
            ]
          : []),
        { text: 'Rename', onclick: () => onRename(l) },
        {
          text: 'Remove this note',
          hint: 'For everyone in this conversation',
          onclick: () =>
            onClose()
              .then(onBack)
              .catch(() => {}),
        },
      ])
    },
  })

  // Remove a line, with a few seconds to undo.
  const remove = (it) => {
    onMark(it.key, 'gone').catch(() => {})
    clearTimeout(undoTimer)
    undo.replaceChildren(
      el('span', { text: 'Line removed.' }),
      el('button', {
        class: 'link',
        type: 'button',
        text: 'Undo',
        onclick: () => {
          onMark(it.key, it.state === 'done' ? 'done' : 'open').catch(() => {})
          undo.hidden = true
        },
      }),
    )
    undo.hidden = false
    undoTimer = setTimeout(() => (undo.hidden = true), 6000)
  }

  const lineMenu = (it) => {
    const l = getList()
    const wish = l?.type === 'wish'
    const ownWish = wish && l.author === me
    const asks = l?.type === 'asks'
    const isAsk = it.body.startsWith(ASK)
    return sheet([
      ...(asks
        ? [
            ...(it.by === me
              ? [
                  it.state === 'done'
                    ? {
                        text: 'Open it again',
                        onclick: () => onMark(it.key, 'open').catch(() => {}),
                      }
                    : {
                        text: isAsk ? 'Sorted, thanks!' : 'Done (given, or back home)',
                        onclick: () => onMark(it.key, 'done').catch(() => {}),
                      },
                ]
              : [
                  it.claimedBy.includes(me)
                    ? { text: 'Never mind', onclick: () => onClaim(it.key, false) }
                    : {
                        text: isAsk ? 'I can help' : 'I’ll take it',
                        hint: `${nameOf(it.by)} sees it`,
                        onclick: () => onClaim(it.key, true),
                      },
                ]),
          ]
        : ownWish
          ? []
          : wish
            ? [
                it.claimedBy.includes(me)
                  ? { text: 'I’m not getting it after all', onclick: () => onClaim(it.key, false) }
                  : {
                      text: 'I’m getting this',
                      hint: it.claimedBy.length
                        ? `${who(it.claimedBy)} too`
                        : `Others see it; ${nameOf(l.author)} won’t`,
                      onclick: () => onClaim(it.key, true),
                    },
              ]
            : [
                it.claimedBy.includes(me)
                  ? {
                      text: 'Let it go',
                      hint: 'Someone else can take it',
                      onclick: () => onClaim(it.key, false),
                    }
                  : {
                      text: 'I’ll take this one',
                      hint: it.claimedBy.length
                        ? `With ${who(it.claimedBy)}`
                        : 'Everyone here sees it’s yours',
                      onclick: () => onClaim(it.key, true),
                    },
              ]),
      ...(!mayWrite()
        ? []
        : !asks && (it.by === me || !wish)
          ? [
              {
                text: 'Edit',
                onclick: () => {
                  editing = it.key
                  editingSub = Boolean(it.parent)
                  setSubOf(null)
                  setHeading(it.heading)
                  input.value = it.body
                  grow()
                  submit.textContent = 'Save'
                  input.focus()
                },
              },
            ]
          : []),
      ...(onFlags && !it.heading && !asks && !wish && mayWrite()
        ? [
            {
              text: it.star ? 'Not important' : '⭐ Important',
              onclick: () => onFlags(it.key, { star: !it.star, due: it.due }).catch(() => {}),
            },
            {
              text: it.due ? 'Change due date' : 'Due date…',
              hint: it.due ? `Due ${dueLabel(it.due)}` : 'Shows in Now & today on the day',
              onclick: () => pickDue(it),
            },
            ...(it.due
              ? [
                  {
                    text: 'No due date',
                    onclick: () => onFlags(it.key, { star: it.star }).catch(() => {}),
                  },
                ]
              : []),
          ]
        : []),
      ...(mayWrite()
        ? [...subItemActions(it, l), { text: 'Remove', onclick: () => remove(it) }]
        : []),
    ])
  }

  // Where this note is shared: tap a place to share it there, or to stop.
  const pickPlaces = () => {
    const on = share.sharedTo()
    sheet(
      share.places().map((p) => ({
        text: `${on.includes(p.channelId) ? '✓ ' : ''}${p.where}`,
        hint: on.includes(p.channelId) ? 'Shared: tap to stop' : 'Read only there',
        onclick: () =>
          (on.includes(p.channelId) ? share.onStop(p.channelId) : share.onShare(p.channelId)).catch(
            () => {},
          ),
      })),
    )
  }

  // The maker's choice of who may write.
  const whoWrites = (l) =>
    l.w === 'me'
      ? 'Only you'
      : Array.isArray(l.w)
        ? `You and ${l.w.length === 1 ? nameOf(l.w[0]) : `${l.w.length} people`}`
        : 'Everyone here'
  const pickWriters = (l) => {
    const people = writers.people()
    sheet([
      {
        text: `${l.w ? '' : '✓ '}Everyone here`,
        hint: 'Anyone in this chat or group can add, tick and change lines',
        onclick: () => writers.onSet(null).catch(() => {}),
      },
      {
        text: `${l.w === 'me' ? '✓ ' : ''}Only me`,
        hint: 'Others can read it',
        onclick: () => writers.onSet('me').catch(() => {}),
      },
      ...(people.length
        ? [
            {
              text: `${Array.isArray(l.w) ? '✓ ' : ''}Choose people…`,
              hint: Array.isArray(l.w) ? `${who(l.w)}, and you` : 'Others can read it',
              onclick: () => choosePeople(Array.isArray(l.w) ? l.w : [], people),
            },
          ]
        : []),
    ])
  }
  // Tap names to add or take them away; each tap saves, and the list comes back.
  const choosePeople = (chosen, people) =>
    sheet([
      ...people.map((id) => ({
        text: `${chosen.includes(id) ? '✓ ' : ''}${nameOf(id)}`,
        hint: chosen.includes(id) ? 'Can write' : 'Reads only',
        onclick: async () => {
          const next = chosen.includes(id) ? chosen.filter((x) => x !== id) : [...chosen, id]
          await writers.onSet(next.length ? next : 'me').catch(() => {})
          choosePeople(next, people)
        },
      })),
    ])

  // Sub-items (one level): add one under any line; move my own lines in or out.
  const subItemActions = (it, l) => {
    if (it.heading || l.type === 'asks' || l.type === 'wish') return []
    const out = []
    if (!it.parent) {
      out.push({
        text: 'Add a sub-item',
        hint: 'A line under this one',
        onclick: () => {
          editing = null
          setSubOf(it)
          input.focus()
        },
      })
    }
    if (!mayWrite()) return out
    const text = (sub) =>
      `${it.todo || l.type === 'list' ? TODO_PREFIX : ''}${sub ? SUB_PREFIX : ''}${it.body}`
    const i = l.items.indexOf(it)
    const above = l.items[i - 1]
    if (it.parent) {
      out.push({
        text: 'Not a sub-item',
        onclick: () => onEdit(it.key, text(false)).catch(() => {}),
      })
    } else if (above && !above.heading && !it.subs && !it.body.startsWith(SUB_PREFIX)) {
      const parent = above.parent ? l.items.find((x) => x.key === above.parent) : above
      if (parent && !parent.body.startsWith(SUB_PREFIX))
        out.push({
          text: 'Make it a sub-item',
          hint: `Under “${parent.body}”`,
          onclick: async () => {
            // Saved order can differ from what's shown (done lines sink): put it right under.
            const order = l.items.map((x) => x.key).filter((k) => k !== it.key)
            order.splice(order.indexOf(above.key) + 1, 0, it.key)
            await onReorder(order).catch(() => {})
            await onEdit(it.key, text(true)).catch(() => {})
          },
        })
    }
    return out
  }

  // The phone's own date picker, for one line's due date.
  const pickDue = (it) => {
    const picker = el('input', {
      type: 'date',
      class: 'visually-hidden',
      'aria-label': `Due date for ${it.body}`,
      value: it.due ?? dayKey(Date.now()),
    })
    document.body.append(picker)
    const done = () => picker.remove()
    picker.addEventListener('change', () => {
      if (/^\d{4}-\d{2}-\d{2}$/.test(picker.value))
        onFlags(it.key, { star: it.star, due: picker.value }).catch(() => {})
      done()
    })
    picker.addEventListener('blur', () => setTimeout(done, 500))
    try {
      picker.showPicker()
    } catch {
      picker.classList.remove('visually-hidden')
      picker.focus()
    }
  }

  // Drag by the grip: the line follows the finger; letting go saves the new order for everyone.
  let dragging = null
  const startDrag = (li, grip, e) => {
    e.preventDefault()
    dragging = li
    li.classList.add('dragging')
    try {
      grip.setPointerCapture(e.pointerId)
    } catch {
      // not capturable (e.g. a synthetic event): moves still arrive while over the grip
    }
    const before = [...lines.children].map((x) => x.dataset.key)
    const move = (ev) => {
      const y = ev.clientY
      const prev = li.previousElementSibling
      const next = li.nextElementSibling
      if (prev && y < prev.getBoundingClientRect().top + prev.offsetHeight / 2) {
        lines.insertBefore(li, prev)
      } else if (next && y > next.getBoundingClientRect().top + next.offsetHeight / 2) {
        lines.insertBefore(next, li)
      }
    }
    const end = () => {
      grip.removeEventListener('pointermove', move)
      grip.removeEventListener('pointerup', end)
      grip.removeEventListener('pointercancel', end)
      li.classList.remove('dragging')
      dragging = null
      const dropped = [...lines.children].map((x) => x.dataset.key).filter(Boolean)
      if (dropped.join() !== before.join()) {
        const all = getList()?.items ?? []
        // Lines hidden by a #tag filter keep their place after the shown ones.
        const hidden = all.map((x) => x.key).filter((k) => !dropped.includes(k))
        onReorder(settleOrder(all, [...dropped, ...hidden], li.dataset.key)).catch(() => {})
      }
      shown = '' // redraw from the saved order
      refresh()
    }
    grip.addEventListener('pointermove', move)
    grip.addEventListener('pointerup', end)
    grip.addEventListener('pointercancel', end)
  }

  // Swipe a line left to remove it. Vertical moves still scroll (touch-action: pan-y).
  const swipeable = (li, body, it) => {
    let start = null
    let swiped = false
    body.addEventListener('pointerdown', (e) => {
      start = { x: e.clientX, y: e.clientY, id: e.pointerId }
      swiped = false
    })
    body.addEventListener('pointermove', (e) => {
      if (!start || e.pointerId !== start.id || !mayWrite()) return
      const dx = e.clientX - start.x
      if (!swiped && Math.abs(dx) > 12 && Math.abs(dx) > Math.abs(e.clientY - start.y)) {
        swiped = true
        try {
          body.setPointerCapture(e.pointerId)
        } catch {
          // not capturable: fine
        }
      }
      if (swiped) li.style.transform = `translateX(${Math.min(0, dx)}px)`
    })
    const finish = (e) => {
      if (!start) return
      const dx = e.clientX - start.x
      start = null
      li.style.transform = ''
      if (swiped && dx < -li.offsetWidth * 0.35) remove(it)
    }
    body.addEventListener('pointerup', finish)
    body.addEventListener('pointercancel', () => {
      start = null
      li.style.transform = ''
    })
    body.addEventListener('click', () => {
      if (swiped) return (swiped = false)
      if (getList()?.mirror) return // a shared copy: nothing to do here
      lineMenu(it)
    })
  }

  const who = (ids) => ids.map((id) => (id === me ? 'you' : nameOf(id))).join(', ')
  let shown = ''
  const seenKeys = new Set()
  const refresh = () => {
    if (dragging) return
    const l = getList()
    if (!l) {
      lines.replaceChildren(el('li', { class: 'row-empty', text: 'This note is no longer here.' }))
      return
    }
    const keeping = Boolean(keep?.isKeeping())
    const sig = JSON.stringify([l.title, l.type, l.items, l.keepers, keeping, filterTag])
    if (sig === shown) return
    shown = sig
    // Lines that weren't here last time fade in (not the whole note on first showing).
    const firstDraw = seenKeys.size === 0
    queueMicrotask(() => {
      for (const it of l.items) seenKeys.add(it.key)
      if (firstDraw && !l.items.length) seenKeys.add('')
    })
    keptNote.hidden = !l.kept && !l.stay
    keptNote.classList.toggle('quiet', !l.kept)
    lines.classList.toggle('library', Boolean(l.kept))
    if (l.stay && !l.kept) {
      // An ordinary shared note, kept alive by its people: one quiet line.
      keptNote.replaceChildren(
        el('span', {
          text: `Kept alive by the people in it${keeping ? ', this phone too' : ''}, even if someone leaves. `,
        }),
        keep
          ? el('button', {
              class: 'link',
              type: 'button',
              text: keeping ? 'Stop keeping it here' : 'Help keep it',
              onclick: () => keep.onKeep(!keeping).then(refresh, () => {}),
            })
          : '',
      )
    }
    if (l.kept) {
      const n = l.keepers.length
      keptNote.replaceChildren(
        el('p', {
          text: `📚 Kept by the group, even after people leave. On ${n} ${n === 1 ? 'phone' : 'phones'}${keeping ? ', this one too' : ''}. Adding a line means yours helps keep it.`,
        }),
        keep
          ? el('button', {
              class: keeping ? 'link' : 'btn btn-small',
              type: 'button',
              text: keeping ? 'Stop keeping it on this phone' : 'Help keep it on this phone',
              onclick: () => keep.onKeep(!keeping).then(refresh, () => {}),
            })
          : '',
      )
    }
    titleEl.textContent = l.title
    more.hidden = l.author !== me || Boolean(l.mirror)
    const canWrite = mayWrite()
    form.hidden = !canWrite
    readOnly.hidden = canWrite
    if (!canWrite)
      readOnly.textContent = l.mirror
        ? l.author === me
          ? 'You shared this here. Change it where it lives; your changes show here too.'
          : `Shared by ${nameOf(l.author)}. You can read it; their changes show here.`
        : l.w === 'me'
          ? `Only ${nameOf(l.author)} writes here. You can read it.`
          : `${nameOf(l.author)} chose who writes here. You can read it.`
    checksBtn.hidden =
      l.author !== me || l.kept || l.mirror || (l.type !== 'text' && l.type !== 'list')
    checksBtn.setAttribute('aria-pressed', String(l.type === 'list'))
    checksBtn.classList.toggle('on', l.type === 'list')
    bar.querySelector('h1').textContent = l.kept
      ? 'Library'
      : l.type === 'asks'
        ? 'Asks & offers'
        : l.type === 'wish'
          ? 'Wish list'
          : l.type === 'list'
            ? 'List'
            : 'Note'
    sideChips.hidden = l.type !== 'asks'
    wishNote.hidden = !(l.type === 'wish' && l.author === me)
    // #tags: every tag in the note as a chip; tapping one shows only its lines.
    const tags = [...new Set(l.items.flatMap((it) => tagsOf(it.body)))].sort()
    if (filterTag && !tags.includes(filterTag)) filterTag = null
    const kidsOf = (key) => l.items.filter((x) => x.parent === key)
    const matches = (it) =>
      tagsOf(it.body).includes(filterTag) ||
      kidsOf(it.key).some((k) => tagsOf(k.body).includes(filterTag)) ||
      (it.parent &&
        tagsOf(l.items.find((x) => x.key === it.parent)?.body ?? '').includes(filterTag))
    const showing = filterTag ? l.items.filter((it) => !it.heading && matches(it)) : l.items
    tagBar.hidden = tags.length === 0
    tagBar.replaceChildren(
      ...(filterTag
        ? [
            el('button', {
              class: 'tag-chip on',
              type: 'button',
              'aria-label': `Show all lines, not only #${filterTag}`,
              text: `#${filterTag} ✕`,
              onclick: () => setFilter(null),
            }),
            onSearchTag
              ? el('button', {
                  class: 'link',
                  type: 'button',
                  text: `#${filterTag} in all notes`,
                  onclick: () => onSearchTag(filterTag),
                })
              : '',
          ]
        : tags.map((t) =>
            el('button', {
              class: 'tag-chip',
              type: 'button',
              text: `#${t}`,
              onclick: () => setFilter(t),
            }),
          )),
    )
    const page = isPage()
    lines.classList.toggle('page-note', page)
    lines.replaceChildren(
      ...(showing.length
        ? showing.map((it, i) => {
            // On a page, a name only where a run of someone's lines starts.
            const named = !page || i === 0 || showing[i - 1].by !== it.by
            // Who added it (if not me), and who's taken it on ("🙋 Ben, you").
            const subText = [
              // A library line someone else carries for its author: the keeper's say-so.
              it.keptCopy ? 'kept by the group' : it.by !== me && named ? nameOf(it.by) : '',
              it.claimedBy.length
                ? l.type === 'asks'
                  ? `${it.body.startsWith(ASK) ? '🙋' : '🤝 with'} ${who(it.claimedBy)} since ${new Date(it.claimedAt).toLocaleDateString([], { day: 'numeric', month: 'short' })}`
                  : `${l.type === 'wish' ? '🎁' : '🙋'} ${who(it.claimedBy)}`
                : '',
              it.editedBy ? `edited by ${it.editedBy === me ? 'you' : nameOf(it.editedBy)}` : '',
              it.subs ? `${it.subs.done}/${it.subs.total} done` : '',
            ]
              .filter(Boolean)
              .join(' · ')
            const today = dayKey(Date.now())
            const dueText = it.due
              ? el('span', {
                  class: `due${it.due < today && it.state !== 'done' ? ' late' : ''}`,
                  text: `Due ${dueLabel(it.due)}`,
                })
              : ''
            const by =
              subText || dueText
                ? el('p', { class: 'row-sub' }, dueText, dueText && subText ? ' · ' : '', subText)
                : ''
            const body = el(
              'div',
              { class: 'row-main swipe' },
              richText(
                'p',
                { class: it.heading ? 'row-title list-heading-text' : 'row-title' },
                it.star ? `⭐ ${it.body}` : it.body,
                { onTag: (t) => setFilter(t) },
              ),
              it.heading ? '' : by,
            )
            const grip = el('button', {
              class: 'grip',
              type: 'button',
              'aria-label': `Move "${it.body}"`,
              text: '⠿',
            })
            const parts = canWrite ? [grip] : []
            if (l.type === 'list' && !it.heading) {
              const box = el('input', { type: 'checkbox', 'aria-label': it.body })
              box.checked = it.state === 'done'
              box.disabled = !canWrite
              box.addEventListener('change', () =>
                onMark(it.key, box.checked ? 'done' : 'open').catch(() => {}),
              )
              parts.push(box)
            }
            parts.push(body)
            const li = el(
              'li',
              {
                class: `row list-item${seenKeys.size && !seenKeys.has(it.key) ? ' new' : ''}${it.heading ? ' list-heading' : ''}${it.parent ? ' sub' : ''}${(l.type === 'list' || l.type === 'asks') && it.state === 'done' && !it.heading ? ' done' : ''}`,
                'data-key': it.key,
              },
              ...parts,
            )
            grip.addEventListener('pointerdown', (e) => startDrag(li, grip, e))
            swipeable(li, body, it)
            return li
          })
        : [el('li', { class: 'row-empty', text: 'Nothing here yet. Add the first line.' })]),
    )
  }
  const tagBar = el('div', { class: 'tag-bar', hidden: '' })
  const setFilter = (t) => {
    filterTag = t
    refresh()
  }
  const keptNote = el('div', { class: 'section-note flush kept-note', hidden: '' })
  const readOnly = el('p', { class: 'section-note flush read-only', hidden: '' })
  const wishNote = el('p', {
    class: 'section-note flush',
    hidden: '',
    text: 'Others can mark what they’re getting. You won’t see who until after the day.',
  })
  const bar = appBar({ title: 'Note', onBack })
  root.replaceChildren(
    bar,
    page(
      el(
        'div',
        { class: 'plan-full' },
        titleEl,
        el('div', { class: 'note-tools' }, checksBtn, more),
        pinBtn,
      ),
      keptNote,
      wishNote,
      sideChips,
      form,
      readOnly,
      subNote,
      error,
      undo,
      tagBar,
      lines,
    ),
  )
  refresh()
  input.focus()
  return refresh
}
