// "Let's meet": plans with a time and a place (CAMPFIRE_V1.md 5.4 `event`). Everything links out
// to the tools people already use: "Map" opens their maps app, "Add to calendar" their calendar.
// No location permission: the place is text someone typed.
import { isSpecialDay } from '../kinds.js'
import { appBar, el, page, row } from './dom.js'

const special = (e) => isSpecialDay(e)

const ANSWERS = [
  ['yes', 'Going'],
  ['maybe', 'Maybe'],
  ['no', "Can't"],
]

// "Fri 5 Dec · 8:00 PM" in the viewer's own zone; all-day plans show the date in the plan's zone.
export function when(e) {
  if (e.allDay) {
    return new Date(e.start).toLocaleDateString([], {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
      timeZone: e.tz,
    })
  }
  const day = new Date(e.start).toLocaleDateString([], {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  })
  const time = (ms) => new Date(ms).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
  return `${day} · ${time(e.start)}${e.end ? `–${time(e.end)}` : ''}`
}

// "Every week" etc., or ''.
export const repeatLabel = (e) =>
  ({ week: 'Every week', '2weeks': 'Every 2 weeks', month: 'Every month', year: 'Every year' })[
    e.every
  ] ?? ''

const counts = (e) =>
  [
    e.answers.yes.length ? `${e.answers.yes.length} going` : '',
    e.answers.maybe.length ? `${e.answers.maybe.length} maybe` : '',
  ]
    .filter(Boolean)
    .join(', ')

// A compact row for the "Plans" strip (1:1) and "Upcoming" (groups). On now: 🔥.
export function planRow(e, onOpen, where = '', now = Date.now()) {
  const on = !e.cancelled && !e.allDay && e.start <= now && (e.end ?? e.start + 3 * 3600_000) > now
  return row({
    lead: el('span', {
      class: 'plan-icon',
      'aria-hidden': 'true',
      text: e.cancelled ? '✕' : on ? '🔥' : special(e) ? '✨' : '📅',
    }),
    title: e.cancelled ? `${e.title} (cancelled)` : e.title,
    subtitle: [where, when(e), repeatLabel(e), e.place, counts(e)].filter(Boolean).join(' · '),
    label: `Plan: ${e.title}, ${when(e)}${e.cancelled ? ', cancelled' : ''}`,
    onclick: () => onOpen(e.key),
  })
}

// "Come by": a plan that starts now. One line, until when, and (optionally) where.
export function renderComeByForm(root, { onSave, onBack }) {
  const pad = (n) => String(n).padStart(2, '0')
  const what = el('input', {
    id: 'comeby-what',
    maxlength: '120',
    autocomplete: 'off',
    placeholder: 'Board games at mine, come by!',
  })
  // Until: about three hours from now, on the half hour.
  const later = new Date(Date.now() + 3 * 3600_000)
  later.setMinutes(later.getMinutes() < 30 ? 30 : 60, 0, 0)
  const until = el('input', {
    id: 'comeby-until',
    type: 'time',
    value: `${pad(later.getHours())}:${pad(later.getMinutes())}`,
  })
  const place = el('input', {
    id: 'comeby-where',
    maxlength: '200',
    autocomplete: 'off',
    placeholder: 'My place, the park…',
  })
  const error = el('p', { class: 'error', role: 'alert' })
  const share = el('button', { class: 'btn btn-small', type: 'button', text: 'Share' })
  share.addEventListener('click', async () => {
    error.textContent = ''
    const start = Date.now()
    const [h, m] = until.value.split(':').map(Number)
    const end = new Date(start)
    end.setHours(h || 0, m || 0, 0, 0)
    if (end.getTime() <= start) end.setDate(end.getDate() + 1) // "until 1 AM": tomorrow
    share.disabled = true
    try {
      await onSave({
        title: what.value,
        start,
        end: end.getTime(),
        tz: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
        place: place.value,
      })
    } catch (err) {
      error.textContent =
        err.message === 'Title needed'
          ? 'What’s happening? A few words is plenty.'
          : "Couldn't share that just now."
      share.disabled = false
    }
  })
  const field = (label, input) =>
    el('label', { class: 'field' }, el('span', { text: label }), input)
  root.replaceChildren(
    appBar({ title: 'Come by', onBack, actions: [share] }),
    page(
      el(
        'div',
        { class: 'compose-post plan-form' },
        field('What’s happening', what),
        field('Until', until),
        field('Where (optional)', place),
        el('p', {
          class: 'section-note',
          text: 'It starts now and shows at the top for everyone here until it’s over. No notifications: people see it when they open Campfire.',
        }),
        error,
      ),
    ),
  )
  what.focus()
}

// One plan: details, answers, Map, Add to calendar; the person who made it can edit or cancel.
export function renderPlan(
  root,
  {
    me,
    personal = false,
    getPlan,
    nameOf,
    onAnswer,
    onMap,
    onCalendar,
    onEdit,
    onCancel,
    getBringList = () => null,
    onBringList,
    getMemories = () => null,
    onMemories,
    onBack,
  },
) {
  const body = el('div', { class: 'plan-full' })
  // A special day's memories: a line or two each year, from anyone here.
  const memoriesSection = () => {
    const l = getMemories()
    if (!l) return ''
    return el(
      'ul',
      { class: 'list card' },
      row({
        lead: el('span', { class: 'plan-icon', 'aria-hidden': 'true', text: '✨' }),
        title: 'Memories',
        subtitle: l.items.length
          ? `${l.items.length} ${l.items.length === 1 ? 'memory' : 'memories'}`
          : 'Add the first one',
        onclick: onMemories,
      }),
    )
  }
  // "Who's bringing what": a List tied to this plan (anyone adds and takes lines; its maker starts it).
  const bringSection = (e) => {
    if (special(e)) return memoriesSection()
    const l = getBringList()
    if (l) {
      const taken = l.items.filter((i) => i.claimedBy.length).length
      return el(
        'ul',
        { class: 'list card' },
        row({
          lead: el('span', { class: 'plan-icon', 'aria-hidden': 'true', text: '🧺' }),
          title: personal ? 'What to bring' : 'Who’s bringing what',
          subtitle: l.items.length
            ? `${l.items.length} ${l.items.length === 1 ? 'thing' : 'things'} · ${taken} taken`
            : 'Nothing on it yet',
          onclick: onBringList,
        }),
      )
    }
    if (e.author !== me || e.cancelled) return ''
    return el('button', {
      class: 'btn btn-quiet',
      type: 'button',
      text: personal ? 'Add a “what to bring” list' : 'Add a “who’s bringing what” list',
      onclick: onBringList,
    })
  }
  const refresh = () => {
    const e = getPlan()
    if (!e) {
      body.replaceChildren(el('p', { class: 'muted', text: 'This plan is no longer here.' }))
      return
    }
    const names = (ids) => ids.map((id) => (id === me ? 'You' : nameOf(id))).join(', ')
    body.replaceChildren(
      el('p', {
        class: 'post-meta',
        text: personal ? 'Personal' : `Plan by ${e.author === me ? 'you' : nameOf(e.author)}`,
      }),
      el('h2', { class: 'post-title big', text: e.cancelled ? `${e.title} (cancelled)` : e.title }),
      el('p', { class: 'plan-when', text: when(e) }),
      e.every
        ? el('p', { class: 'post-meta', text: `Repeats: ${repeatLabel(e).toLowerCase()}` })
        : '',
      e.place ? el('p', { class: 'plan-place', text: e.place }) : '',
      e.note ? el('p', { class: 'post-body', text: e.note }) : '',
      e.link ? el('p', { class: 'post-meta', text: new URL(e.link).hostname }) : '',
      e.cancelled || personal || special(e)
        ? ''
        : el(
            'div',
            { class: 'plan-answers', role: 'group', 'aria-label': 'Your answer' },
            ...ANSWERS.map(([a, label]) =>
              el('button', {
                type: 'button',
                class: `btn btn-small${e.mine === a ? '' : ' btn-quiet'}`,
                'aria-pressed': String(e.mine === a),
                text: label,
                onclick: () => onAnswer(e.key, e.mine === a ? '' : a).catch(() => {}),
              }),
            ),
          ),
      bringSection(e),
      el(
        'div',
        { class: 'plan-who' },
        ...ANSWERS.filter(([a]) => e.answers[a].length).map(([a, label]) =>
          el('p', { class: 'post-meta', text: `${label}: ${names(e.answers[a])}` }),
        ),
      ),
      el(
        'div',
        { class: 'stack' },
        e.place || e.link
          ? el('button', {
              class: 'btn btn-quiet',
              type: 'button',
              text: 'Map',
              onclick: () => onMap(e),
            })
          : '',
        e.cancelled
          ? ''
          : el('button', {
              class: 'btn btn-quiet',
              type: 'button',
              text: 'Add to calendar',
              onclick: () => onCalendar(e),
            }),
        e.author === me
          ? el('button', {
              class: 'btn btn-quiet',
              type: 'button',
              text: 'Edit plan',
              onclick: () => onEdit(e),
            })
          : '',
        e.author === me && !e.cancelled
          ? el('button', {
              class: 'link danger',
              type: 'button',
              text: special(e) ? 'Remove this day' : 'Cancel this plan',
              onclick: () => onCancel(e),
            })
          : '',
      ),
    )
  }
  root.replaceChildren(appBar({ title: 'Plan', onBack }), page(body))
  refresh()
  return refresh
}

// New plan / edit plan. Times are entered in this phone's time zone.
export function renderPlanForm(root, { initial, special: isSpecial = false, onSave, onBack }) {
  const pad = (n) => String(n).padStart(2, '0')
  const localDate = (ms) => {
    const d = new Date(ms)
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
  }
  const localTime = (ms) => {
    const d = new Date(ms)
    return `${pad(d.getHours())}:${pad(d.getMinutes())}`
  }
  const start = initial?.start ?? Date.now() + 24 * 60 * 60 * 1000
  const field = (label, input) =>
    el('label', { class: 'field' }, el('span', { text: label }), input)
  const title = el('input', {
    id: 'plan-title',
    maxlength: '120',
    autocomplete: 'off',
    value: initial?.title ?? '',
    placeholder: isSpecial ? 'Linda’s birthday, our anniversary…' : '',
  })
  const date = el('input', { id: 'plan-date', type: 'date', value: localDate(start) })
  const time = el('input', {
    id: 'plan-time',
    type: 'time',
    value: initial?.allDay ? '19:00' : localTime(start),
  })
  const endTime = el('input', {
    id: 'plan-end',
    type: 'time',
    value: initial?.end ? localTime(initial.end) : '',
  })
  const allDay = el('input', {
    id: 'plan-allday',
    type: 'checkbox',
    class: 'switch',
    role: 'switch',
  })
  allDay.checked = Boolean(initial?.allDay) || isSpecial
  const every = el(
    'select',
    { id: 'plan-every', class: 'row-select' },
    ...[
      ['', 'Doesn’t repeat'],
      ['week', 'Every week'],
      ['2weeks', 'Every 2 weeks'],
      ['month', 'Every month'],
      ['year', 'Every year'],
    ].map(([value, text]) => el('option', { value, text })),
  )
  every.value = isSpecial ? 'year' : (initial?.every ?? '')
  // Special days: pick what kind of day; it puts its emoji in front of the name.
  const KINDS = [
    ['🎂', 'Birthday'],
    ['💍', 'Anniversary'],
    ['🤝', 'Friendiversary'],
    ['🎉', 'Holiday'],
    ['⭐', 'Other'],
  ]
  const kindChips = el(
    'div',
    { class: 'chips', role: 'group', 'aria-label': 'Kind of day' },
    ...KINDS.map(([emoji, label]) =>
      el('button', {
        class: 'chip',
        type: 'button',
        text: `${emoji} ${label}`,
        onclick: () => {
          const bare = title.value.replace(/^(🎂|💍|🤝|🎉|⭐)\s*/u, '')
          title.value = `${emoji} ${bare}`
          title.focus()
        },
      }),
    ),
  )
  const place = el('input', {
    id: 'plan-place',
    maxlength: '200',
    autocomplete: 'off',
    value: initial?.place ?? '',
  })
  const link = el('input', {
    id: 'plan-link',
    type: 'url',
    maxlength: '500',
    autocomplete: 'off',
    value: initial?.link ?? '',
    placeholder: 'https://… (map pin, venue, tickets)',
  })
  const note = el('textarea', { id: 'plan-note', rows: '3', maxlength: '500' })
  note.value = initial?.note ?? ''
  const timeRow = el(
    'div',
    { class: 'field-row' },
    field('Starts', time),
    field('Ends (optional)', endTime),
  )
  const sync = () => (timeRow.hidden = allDay.checked)
  allDay.addEventListener('change', sync)
  sync()
  const error = el('p', { class: 'error', role: 'alert' })
  const save = el('button', {
    class: 'btn btn-small',
    type: 'button',
    text: initial ? 'Save' : 'Share',
  })
  save.addEventListener('click', async () => {
    error.textContent = ''
    const startMs = new Date(
      `${date.value}T${allDay.checked ? '00:00' : time.value || '00:00'}`,
    ).getTime()
    let endMs = null
    if (!allDay.checked && endTime.value) {
      endMs = new Date(`${date.value}T${endTime.value}`).getTime()
      if (endMs < startMs) endMs += 24 * 60 * 60 * 1000 // ends after midnight
    }
    if (!date.value || Number.isNaN(startMs)) return (error.textContent = 'Pick a date.')
    if (link.value.trim() && !/^https:\/\//i.test(link.value.trim()))
      return (error.textContent = 'Links must start with https://')
    save.disabled = true
    try {
      await onSave({
        title: title.value,
        start: startMs,
        end: endMs,
        allDay: allDay.checked,
        tz: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
        place: place.value,
        link: link.value,
        note: note.value,
        every: isSpecial ? 'year' : every.value || undefined,
      })
    } catch (err) {
      error.textContent =
        err.message === 'Title needed'
          ? 'What’s the plan? Give it a name.'
          : err.message === 'Check the details'
            ? 'Check the details (dates, link).'
            : navigator.onLine
              ? "Couldn't share that just now. Try again in a moment."
              : "You're offline. Your plan is still here: share it when you're back online."
      save.disabled = false
    }
  })
  root.replaceChildren(
    appBar({
      title: isSpecial
        ? initial
          ? 'Edit special day'
          : 'Special day'
        : initial
          ? 'Edit plan'
          : "Let's meet",
      onBack,
      actions: [save],
    }),
    page(
      el(
        'div',
        { class: 'compose-post plan-form' },
        ...(isSpecial
          ? [
              kindChips,
              field('Whose day, or what day?', title),
              field('Date (it comes back every year)', date),
            ]
          : [
              field('What', title),
              field('Day', date),
              el(
                'label',
                { class: 'row', for: 'plan-allday' },
                el('span', { class: 'row-main row-title', text: 'All day' }),
                allDay,
              ),
              timeRow,
              el(
                'label',
                { class: 'row', for: 'plan-every' },
                el('span', { class: 'row-main row-title', text: 'Repeats' }),
                every,
              ),
            ]),
        ...(isSpecial ? [] : [field('Where', place), field('Link (optional)', link)]),
        field('Note (optional)', note),
        error,
      ),
    ),
  )
  title.focus()
}
