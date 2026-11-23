// Draws (CAMPFIRE_V1.md 5.4 `draw` / `dcommit` / `dreveal` / `dnames`; draws.js):
// - Draw a winner: who makes supper, who hosts next, a raffle. Fair: everyone's phone adds its own
//   randomness, so nobody can steer it, not even the organiser.
// - Draw names: Secret Santa and gift exchanges. Each person sees only who they give to.
import { appBar, el, page, row } from './dom.js'

export function drawRow(d, onOpen, where = '') {
  const state =
    d.kind === 'names'
      ? `Draw names · ${d.people.length} people`
      : d.phase === 'open'
        ? `Draw · ${d.commits.size} ready`
        : d.result
          ? `Drawn: ${d.result.slice(0, d.pick).join(', ')}`
          : 'Drawing…'
  return row({
    lead: el('span', {
      class: 'plan-icon',
      'aria-hidden': 'true',
      text: d.kind === 'names' ? '🎁' : '🎲',
    }),
    title: d.title,
    subtitle: [where, state].filter(Boolean).join(' · '),
    label: `Draw: ${d.title}`,
    onclick: () => onOpen(d.key),
  })
}

// members: [{ userId, name, canSeal }] (canSeal: their phone has shared a key for sealed draws).
export function renderDrawForm(root, { members, onWinner, onNames, onBack }) {
  let mode = 'winner'
  const title = el('input', { id: 'draw-title', maxlength: '120', autocomplete: 'off' })
  const opts = el('textarea', { id: 'draw-opts', rows: '6', maxlength: '3000' })
  opts.value = members.map((m) => m.name).join('\n') // by default: draw from everyone here
  const pick = el(
    'select',
    { id: 'draw-pick', class: 'row-select' },
    ...[1, 2, 3].map((n) => el('option', { value: String(n), text: String(n) })),
  )
  const note = el('input', {
    id: 'draw-note',
    maxlength: '300',
    autocomplete: 'off',
    placeholder: 'Budget $30, swap on Dec 20',
  })
  const chosen = new Set(members.filter((m) => m.canSeal).map((m) => m.userId))
  const apartOf = new Map() // userId -> userId kept apart
  const people = el('ul', { class: 'list card' })
  const drawPeople = () =>
    people.replaceChildren(
      ...members.map((m) => {
        const box = el('input', {
          type: 'checkbox',
          'aria-label': m.name,
          ...(m.canSeal ? {} : { disabled: '' }),
        })
        box.checked = chosen.has(m.userId)
        box.addEventListener('change', () => {
          if (box.checked) chosen.add(m.userId)
          else chosen.delete(m.userId)
        })
        const apart = el(
          'select',
          { class: 'row-select', 'aria-label': `Keep ${m.name} apart from` },
          el('option', { value: '', text: 'Anyone' }),
          ...members
            .filter((o) => o.userId !== m.userId)
            .map((o) => el('option', { value: o.userId, text: `Not ${o.name}` })),
        )
        apart.value = apartOf.get(m.userId) ?? ''
        apart.addEventListener('change', () => apartOf.set(m.userId, apart.value))
        return el(
          'li',
          { class: 'row list-item' },
          box,
          el(
            'div',
            { class: 'row-main' },
            el('p', { class: 'row-title', text: m.name }),
            m.canSeal ? '' : el('p', { class: 'row-sub', text: 'Needs to open this group first' }),
          ),
          apart,
        )
      }),
    )
  const winnerPart = el(
    'div',
    { class: 'stack' },
    el('label', { class: 'field' }, el('span', { text: 'Draw from (one per line)' }), opts),
    el(
      'label',
      { class: 'row', for: 'draw-pick' },
      el('span', { class: 'row-main row-title', text: 'How many to draw' }),
      pick,
    ),
    el('p', {
      class: 'section-note',
      text: 'Fair: everyone’s phone here adds its own randomness, so nobody can steer the result, not even you. Tap “Draw now” when people are ready.',
    }),
  )
  const namesPart = el(
    'div',
    { class: 'stack' },
    el('p', { class: 'section-label', text: 'Who’s in (and who they shouldn’t draw)' }),
    people,
    el('label', { class: 'field' }, el('span', { text: 'Note (optional)' }), note),
    el('p', {
      class: 'section-note',
      text: 'Your phone makes the matches, seals each one so only that person can open it, and forgets them. Everyone sees only who they give to.',
    }),
  )
  const tabs = el('div', { class: 'chips', role: 'tablist', 'aria-label': 'Kind of draw' })
  const drawTabs = () => {
    tabs.replaceChildren(
      ...[
        ['winner', '🎲 Draw a winner'],
        ['names', '🎁 Draw names'],
      ].map(([k, label]) =>
        el('button', {
          class: k === mode ? 'chip on' : 'chip',
          type: 'button',
          role: 'tab',
          'aria-selected': String(k === mode),
          text: label,
          onclick: () => {
            mode = k
            drawTabs()
          },
        }),
      ),
    )
    winnerPart.hidden = mode !== 'winner'
    namesPart.hidden = mode !== 'names'
    title.placeholder = mode === 'winner' ? 'Who makes supper?' : 'Christmas gift exchange'
  }
  drawPeople()
  drawTabs()
  const error = el('p', { class: 'error', role: 'alert' })
  const share = el('button', { class: 'btn btn-small', type: 'button', text: 'Share' })
  share.addEventListener('click', async () => {
    error.textContent = ''
    share.disabled = true
    try {
      if (mode === 'winner') {
        await onWinner({
          title: title.value,
          opts: opts.value.split('\n'),
          pick: Number(pick.value),
        })
      } else {
        const ids = [...chosen]
        const apart = [...apartOf]
          .filter(([a, b]) => b && ids.includes(a) && ids.includes(b))
          .map(([a, b]) => [a, b])
        await onNames({ title: title.value, people: ids, apart, note: note.value })
      }
    } catch (err) {
      error.textContent =
        err.message === 'Title needed'
          ? 'Give the draw a name.'
          : err.message === 'Two options needed'
            ? 'Put at least two things to draw from, one per line.'
            : err.message === 'No match'
              ? 'There’s no way to match everyone with those rules. Loosen a “not” or add someone.'
              : err.message === 'Check the details'
                ? 'Check the details (how many to draw must be fewer than the options).'
                : "Couldn't share that just now."
      share.disabled = false
    }
  })
  root.replaceChildren(
    appBar({ title: 'Draw', onBack, actions: [share] }),
    page(
      el(
        'div',
        { class: 'compose-post plan-form' },
        tabs,
        el('label', { class: 'field' }, el('span', { text: 'Name' }), title),
        winnerPart,
        namesPart,
        error,
      ),
    ),
  )
  title.focus()
}

// getDraw() → the draw, with `result` (winners first) and `waiting` (names) worked out;
// getMatch() → for name draws, the name I give to (or null).
export function renderDraw(root, { me, getDraw, nameOf, onStart, onFinish, onBack }) {
  const body = el('div', { class: 'plan-full' })
  let shown = ''
  const refresh = () => {
    const d = getDraw()
    const sig = JSON.stringify(d, (k, v) => (v instanceof Map ? [...v] : v))
    if (sig === shown) return
    shown = sig
    if (!d) {
      body.replaceChildren(el('p', { class: 'muted', text: 'This draw is no longer here.' }))
      return
    }
    const by = `by ${d.author === me ? 'you' : nameOf(d.author)}`
    if (d.kind === 'names') {
      body.replaceChildren(
        el('p', { class: 'post-meta', text: `Draw names · ${by}` }),
        el('h2', { class: 'post-title big', text: d.title }),
        d.note ? el('p', { class: 'post-body', text: d.note }) : '',
        d.people.includes(me)
          ? el(
              'div',
              { class: 'card draw-result' },
              el('p', { class: 'muted', text: 'You’re giving to' }),
              el('p', { class: 'draw-winner', text: d.match ?? 'Opening…' }),
              el('p', { class: 'section-note', text: 'Only you can see this.' }),
            )
          : el('p', { class: 'muted', text: 'You’re not in this one.' }),
        el('p', {
          class: 'section-note',
          text: `In it: ${d.people.map((id) => (id === me ? 'you' : nameOf(id))).join(', ')}`,
        }),
      )
      return
    }
    const names = (ids) => ids.map((id) => (id === me ? 'you' : nameOf(id))).join(', ')
    body.replaceChildren(
      el('p', { class: 'post-meta', text: `Draw · ${by} · pick ${d.pick}` }),
      el('h2', { class: 'post-title big', text: d.title }),
      d.result
        ? el(
            'div',
            { class: 'card draw-result' },
            el('p', { class: 'muted', text: d.pick === 1 ? 'Drawn' : 'Drawn, in order' }),
            ...d.result.slice(0, d.pick).map((o) => el('p', { class: 'draw-winner', text: o })),
          )
        : '',
      el(
        'p',
        { class: 'plan-when' },
        d.phase === 'open'
          ? `${d.commits.size} ${d.commits.size === 1 ? 'phone is' : 'phones are'} ready (${names([...d.commits.keys()])})`
          : d.result
            ? `Drawn with randomness from ${names(d.who.filter((id) => !d.skip.includes(id)))}`
            : d.waiting.length
              ? `Waiting for ${names(d.waiting)} to open Campfire`
              : 'Drawing…',
      ),
      el('p', { class: 'section-note', text: `From: ${d.opts.join(', ')}` }),
      d.author === me && d.phase === 'open' && d.commits.size >= 1
        ? el('button', {
            class: 'btn',
            type: 'button',
            text: 'Draw now',
            onclick: () => onStart(d),
          })
        : '',
      d.author === me && d.phase === 'reveal' && !d.result && d.waiting.length
        ? el('button', {
            class: 'btn btn-quiet',
            type: 'button',
            text: `Draw without ${names(d.waiting)}`,
            onclick: () => onFinish(d),
          })
        : '',
    )
  }
  root.replaceChildren(appBar({ title: 'Draw', onBack }), page(body))
  refresh()
  return refresh
}
