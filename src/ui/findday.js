// "Find a day" (CAMPFIRE_V1.md 5.4 `fday` / `favail`): the organiser offers a few days (or times);
// everyone answers each one ✓ / maybe / ✗, openly, by name, because that's what makes scheduling
// work. The best option rises to the top and the organiser turns it into a plan with one tap.
import { appBar, el, page, row } from './dom.js'

const ANSWERS = [
  ['yes', '✓', 'Works'],
  ['maybe', '?', 'Maybe'],
  ['no', '✗', 'Can’t'],
]

export function optionLabel(f, at) {
  const day = new Date(at).toLocaleDateString([], {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    ...(f.allDay ? { timeZone: f.tz } : {}),
  })
  if (f.allDay) return day
  return `${day} · ${new Date(at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}`
}

export function findRow(f, onOpen, where = '') {
  const best = f.best !== null ? `best so far: ${optionLabel(f, f.best)}` : 'no answers yet'
  return row({
    lead: el('span', { class: 'plan-icon', 'aria-hidden': 'true', text: '🗓️' }),
    title: f.title,
    subtitle: [where, f.chosen !== null ? `decided: ${optionLabel(f, f.chosen)}` : best]
      .filter(Boolean)
      .join(' · '),
    label: `Finding a day: ${f.title}`,
    onclick: () => onOpen(f.key),
  })
}

// The organiser picks a start day, how many days, and (optionally) a time; then drops any days
// that don't suit.
export function renderFindForm(root, { onSave, onBack }) {
  const pad = (n) => String(n).padStart(2, '0')
  const today = new Date()
  today.setDate(today.getDate() + 1)
  const title = el('input', {
    id: 'find-title',
    maxlength: '120',
    autocomplete: 'off',
    placeholder: 'Cabin weekend, band practice, dinner…',
  })
  const from = el('input', {
    id: 'find-from',
    type: 'date',
    value: `${today.getFullYear()}-${pad(today.getMonth() + 1)}-${pad(today.getDate())}`,
  })
  const count = el(
    'select',
    { id: 'find-count', class: 'row-select' },
    ...[3, 5, 7, 14, 21].map((n) => el('option', { value: String(n), text: `${n} days` })),
  )
  count.value = '7'
  const atTime = el('input', {
    id: 'find-attime',
    type: 'checkbox',
    class: 'switch',
    role: 'switch',
  })
  const time = el('input', { id: 'find-time', type: 'time', value: '19:00' })
  const timeField = el('label', { class: 'field' }, el('span', { text: 'At' }), time)
  const days = el('div', { class: 'chips', role: 'group', 'aria-label': 'Days to offer' })
  let off = new Set() // days (yyyy-mm-dd) dropped by the organiser
  const dayList = () => {
    const start = new Date(`${from.value}T00:00`)
    if (Number.isNaN(start.getTime())) return []
    return Array.from({ length: Number(count.value) }, (_, i) => {
      const d = new Date(start)
      d.setDate(d.getDate() + i)
      return d
    })
  }
  const key = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
  const drawDays = () => {
    days.replaceChildren(
      ...dayList().map((d) => {
        const k = key(d)
        return el('button', {
          type: 'button',
          class: off.has(k) ? 'chip' : 'chip on',
          'aria-pressed': String(!off.has(k)),
          text: d.toLocaleDateString([], { weekday: 'short', day: 'numeric' }),
          onclick: () => {
            if (off.has(k)) off.delete(k)
            else off.add(k)
            drawDays()
          },
        })
      }),
    )
  }
  const sync = () => (timeField.hidden = !atTime.checked)
  atTime.addEventListener('change', sync)
  from.addEventListener('change', () => ((off = new Set()), drawDays()))
  count.addEventListener('change', drawDays)
  sync()
  drawDays()
  const error = el('p', { class: 'error', role: 'alert' })
  const share = el('button', { class: 'btn btn-small', type: 'button', text: 'Share' })
  share.addEventListener('click', async () => {
    error.textContent = ''
    const opts = dayList()
      .filter((d) => !off.has(key(d)))
      .map((d) =>
        new Date(`${key(d)}T${atTime.checked ? time.value || '19:00' : '00:00'}`).getTime(),
      )
    share.disabled = true
    try {
      await onSave({
        title: title.value,
        opts,
        allDay: !atTime.checked,
        tz: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
      })
    } catch (err) {
      error.textContent =
        err.message === 'Title needed'
          ? 'What are you finding a day for?'
          : err.message === 'Two options needed'
            ? 'Leave at least two days to choose from.'
            : "Couldn't share that just now."
      share.disabled = false
    }
  })
  const field = (label, input) =>
    el('label', { class: 'field' }, el('span', { text: label }), input)
  root.replaceChildren(
    appBar({ title: 'Find a day', onBack, actions: [share] }),
    page(
      el(
        'div',
        { class: 'compose-post plan-form' },
        field('What for', title),
        el(
          'div',
          { class: 'field-row' },
          field('From', from),
          el('label', { class: 'field' }, el('span', { text: 'For' }), count),
        ),
        el(
          'label',
          { class: 'row', for: 'find-attime' },
          el('span', { class: 'row-main row-title', text: 'At a set time' }),
          atTime,
        ),
        timeField,
        el('p', { class: 'section-label', text: 'Days to offer (tap to drop one)' }),
        days,
        el('p', {
          class: 'section-note',
          text: 'Everyone here marks each day ✓, maybe or ✗. Answers are shown by name, so you can see what works.',
        }),
        error,
      ),
    ),
  )
  title.focus()
}

export function renderFind(
  root,
  { me, getFind, nameOf, onAnswer, onChoose, onOpenPlan = null, onBack },
) {
  const body = el('div', { class: 'plan-full' })
  let shown = ''
  const names = (ids) => ids.map((id) => (id === me ? 'you' : nameOf(id))).join(', ')
  const refresh = () => {
    const f = getFind()
    const sig = JSON.stringify(f)
    if (sig === shown) return
    shown = sig
    if (!f) {
      body.replaceChildren(el('p', { class: 'muted', text: 'This is no longer here.' }))
      return
    }
    const decided = f.chosen !== null
    body.replaceChildren(
      el('p', {
        class: 'post-meta',
        text: `Finding a day · by ${f.author === me ? 'you' : nameOf(f.author)} · ${f.answered} answered`,
      }),
      el('h2', { class: 'post-title big', text: f.title }),
      decided ? el('p', { class: 'plan-when', text: `Decided: ${optionLabel(f, f.chosen)}` }) : '',
      decided && onOpenPlan
        ? el('button', {
            class: 'btn btn-small',
            type: 'button',
            text: 'See the event',
            onclick: onOpenPlan,
          })
        : '',
      el(
        'ul',
        { class: 'list card find-options' },
        ...f.opts.map((o) => {
          const who = [
            o.yes.length ? `✓ ${names(o.yes)}` : '',
            o.maybe.length ? `? ${names(o.maybe)}` : '',
            o.no.length ? `✗ ${names(o.no)}` : '',
          ]
            .filter(Boolean)
            .join(' · ')
          const isBest = !decided && o.at === f.best
          return el(
            'li',
            {
              class: `row find-option${isBest ? ' best' : ''}${o.at === f.chosen ? ' chosen' : ''}`,
            },
            el(
              'div',
              { class: 'row-main' },
              el('p', {
                class: 'row-title',
                text: `${optionLabel(f, o.at)}${isBest ? ' · best so far' : ''}`,
              }),
              who ? el('p', { class: 'row-sub', text: who }) : '',
            ),
            decided || f.closed
              ? ''
              : el(
                  'div',
                  { class: 'find-answers', role: 'group', 'aria-label': optionLabel(f, o.at) },
                  ...ANSWERS.map(([a, mark, label]) =>
                    el('button', {
                      type: 'button',
                      class: `answer${o.mine === a ? ' on' : ''}`,
                      'aria-pressed': String(o.mine === a),
                      'aria-label': label,
                      text: mark,
                      onclick: () => onAnswer(o.at, o.mine === a ? '' : a).catch(() => {}),
                    }),
                  ),
                ),
          )
        }),
      ),
      f.author === me && !decided && f.best !== null
        ? el('button', {
            class: 'btn',
            type: 'button',
            text: `Make ${optionLabel(f, f.best)} the event`,
            onclick: () => onChoose(f.best),
          })
        : '',
    )
  }
  root.replaceChildren(appBar({ title: 'Find a day', onBack }), page(body))
  refresh()
  return refresh
}
