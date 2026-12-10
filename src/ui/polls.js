// Polls with secret ballots (CAMPFIRE_V1.md 5.5): nobody, not even whoever made the poll, can see
// who voted what; each member votes once (and can change it until the poll closes). Results show
// when it closes. (Older "Find a time" polls, whose options are times, still show; new ones are
// made with Find a day, which shows answers by name.)
import { appBar, bottomBar, el, page, row } from './dom.js'

const when = (ms) =>
  new Date(Number(ms)).toLocaleString([], {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
  })
const label = (poll, o) => (poll.when ? when(o.text) : o.text)
// Result bar. Width is set through the CSSOM (allowed by the CSP), never a style attribute.
const bar = (pct) => {
  const fill = el('span', { class: 'poll-fill' })
  fill.style.width = `${pct}%`
  return el('span', { class: 'poll-bar' }, fill)
}
const closesIn = (ms, now = Date.now()) => {
  const d = ms - now
  if (d <= 0) return 'closed'
  const h = Math.round(d / 3_600_000)
  return h < 1
    ? 'closes within the hour'
    : h < 48
      ? `closes in ${h} h`
      : `closes in ${Math.round(h / 24)} days`
}

export function pollRow(p, onOpen, where = '') {
  return row({
    lead: el('span', { class: 'plan-icon', 'aria-hidden': 'true', text: p.when ? '🗓️' : '🗳️' }),
    title: p.q,
    subtitle: [where, p.closed ? 'Closed · see results' : `Secret ballot · ${closesIn(p.closes)}`]
      .filter(Boolean)
      .join(' · '),
    label: `Poll: ${p.q}${p.closed ? ', closed' : ''}`,
    onclick: () => onOpen(p.key),
  })
}

export function renderPoll(
  root,
  {
    me,
    getPoll,
    myKey,
    myChoice,
    results,
    nameOf,
    onVote,
    onAddOption,
    onClose,
    onMakePlan,
    onBack,
  },
) {
  const body = el('div', { class: 'plan-full' })
  let picked = null
  let shown = ''
  const refresh = () => {
    const p = getPoll()
    if (!p) {
      body.replaceChildren(el('p', { class: 'muted', text: 'This poll is no longer here.' }))
      return
    }
    const res = results(p)
    const mine = myChoice(p.key)
    const sig = JSON.stringify([p, mine, res && [...res.counts], res?.voters])
    if (sig === shown) return
    shown = sig
    picked ??= new Set(mine ?? [])
    const canVote = p.ring.includes(myKey())
    const head = [
      el('p', {
        class: 'post-meta',
        text: `Poll by ${p.author === me ? 'you' : nameOf(p.author)} · ${closesIn(p.closes)}`,
      }),
      el('h2', { class: 'post-title big', text: p.q }),
      el('p', {
        class: 'section-note',
        text: 'Secret ballot: nobody, not even whoever made the poll, can see who voted what.',
      }),
    ]
    if (p.closed) {
      const total = res?.voters ?? 0
      const max = Math.max(1, ...p.options.map((o) => res?.counts.get(o.key) ?? 0))
      const winner = p.options.reduce(
        (best, o) =>
          (res?.counts.get(o.key) ?? 0) > (res?.counts.get(best?.key) ?? -1) ? o : best,
        null,
      )
      body.replaceChildren(
        ...head,
        el('p', { class: 'plan-when', text: `${total} ${total === 1 ? 'vote' : 'votes'}` }),
        el(
          'ul',
          { class: 'list card poll-results' },
          ...p.options.map((o) => {
            const n = res?.counts.get(o.key) ?? 0
            return el(
              'li',
              { class: 'row' },
              el(
                'div',
                { class: 'row-main' },
                el('p', {
                  class: 'row-title',
                  text: `${label(p, o)}${(mine ?? []).includes(o.key) ? ' (your vote)' : ''}`,
                }),
                bar(Math.round((100 * n) / max)),
              ),
              el('span', { class: 'row-meta', text: String(n) }),
            )
          }),
        ),
        total > 0 && total < 3
          ? el('p', {
              class: 'section-note',
              text: 'With very few voters, totals can show how people voted.',
            })
          : '',
        total === 0
          ? el('p', {
              class: 'section-note',
              text: 'Ballots arrive as people come online. Check back soon.',
            })
          : '',
        p.when && p.author === me && winner && res?.counts.get(winner.key)
          ? el('button', {
              class: 'btn',
              type: 'button',
              text: `Make ${when(winner.text)} an event`,
              onclick: () => onMakePlan(p, Number(winner.text)),
            })
          : '',
      )
    } else {
      const options = el(
        'ul',
        { class: 'list card' },
        ...p.options.map((o) => {
          const box = el('input', {
            type: p.multi ? 'checkbox' : 'radio',
            name: 'poll-option',
            'aria-label': label(p, o),
          })
          box.checked = picked.has(o.key)
          box.disabled = !canVote
          box.addEventListener('change', () => {
            if (!p.multi) picked.clear()
            if (box.checked) picked.add(o.key)
            else picked.delete(o.key)
          })
          return el(
            'label',
            { class: 'row list-item' },
            box,
            el('div', { class: 'row-main' }, el('p', { class: 'row-title', text: label(p, o) })),
          )
        }),
      )
      const note = el('p', { class: 'error', role: 'alert' })
      const voteBtn = el('button', {
        class: 'btn',
        type: 'button',
        text: mine ? 'Change my vote' : 'Vote',
        onclick: async () => {
          note.textContent = ''
          if (!picked.size) return (note.textContent = 'Pick an option first.')
          voteBtn.disabled = true
          try {
            await onVote(p, [...picked])
            shown = ''
            refresh()
          } catch {
            note.textContent = "Couldn't cast that vote just now. Try again in a moment."
            voteBtn.disabled = false
          }
        },
      })
      let add = ''
      if (p.open && canVote) {
        const input = el('input', {
          maxlength: '100',
          autocomplete: 'off',
          placeholder: p.when ? '' : 'Add an option',
          type: p.when ? 'datetime-local' : 'text',
          'aria-label': 'Add an option',
        })
        add = el(
          'form',
          { class: 'list-add' },
          input,
          el('button', { class: 'btn btn-small btn-quiet', type: 'submit', text: 'Add' }),
        )
        add.addEventListener('submit', (e) => {
          e.preventDefault()
          const v = p.when ? String(new Date(input.value).getTime()) : input.value
          if (input.value)
            onAddOption(p, v)
              .then(() => (input.value = ''))
              .catch(() => {})
        })
      }
      body.replaceChildren(
        ...head,
        options,
        add,
        canVote
          ? el(
              'div',
              { class: 'stack' },
              bottomBar(voteBtn),
              note,
              mine
                ? el('p', {
                    class: 'section-note',
                    text: 'You voted. You can change it until the poll closes.',
                  })
                : '',
            )
          : el('p', {
              class: 'section-note',
              text: "You joined after this poll started, so you can't vote in it.",
            }),
        p.author === me
          ? el('button', {
              class: 'link danger',
              type: 'button',
              text: 'Close the poll now',
              onclick: () => onClose(p).catch(() => {}),
            })
          : '',
      )
    }
  }
  root.replaceChildren(appBar({ title: 'Poll', onBack }), page(body))
  refresh()
  return refresh
}

const DURATIONS = [
  ['1 hour', 3_600_000],
  ['1 day', 86_400_000],
  ['3 days', 3 * 86_400_000],
  ['1 week', 7 * 86_400_000],
]

export function renderPollForm(root, { onCreate, onBack }) {
  const q = el('input', {
    id: 'poll-q',
    maxlength: '200',
    autocomplete: 'off',
    placeholder: 'What should we decide?',
  })
  const findTime = el('input', {
    id: 'poll-when',
    type: 'checkbox',
    class: 'switch',
    role: 'switch',
  })
  const multi = el('input', { id: 'poll-multi', type: 'checkbox', class: 'switch', role: 'switch' })
  const open = el('input', { id: 'poll-open', type: 'checkbox', class: 'switch', role: 'switch' })
  const closes = el(
    'select',
    { id: 'poll-closes', class: 'row-select' },
    ...DURATIONS.map(([t, ms]) => el('option', { value: String(ms), text: t })),
  )
  closes.value = String(86_400_000)
  const optionsBox = el('div', { class: 'stack' })
  const addRow = () => {
    if (optionsBox.children.length >= 10) return
    optionsBox.append(
      el('input', {
        class: 'poll-opt',
        maxlength: '100',
        autocomplete: 'off',
        type: findTime.checked ? 'datetime-local' : 'text',
        placeholder: `Option ${optionsBox.children.length + 1}`,
      }),
    )
  }
  const reset = () => {
    optionsBox.replaceChildren()
    addRow()
    addRow()
    if (findTime.checked) {
      multi.checked = true // "Find a time": tick every time that works
      q.placeholder = 'When can everyone make it?'
    }
  }
  findTime.addEventListener('change', reset)
  reset()
  const error = el('p', { class: 'error', role: 'alert' })
  const create = el('button', { class: 'btn btn-small', type: 'button', text: 'Share' })
  create.addEventListener('click', async () => {
    error.textContent = ''
    const raw = [...optionsBox.querySelectorAll('.poll-opt')].map((i) => i.value).filter(Boolean)
    const opts = findTime.checked ? raw.map((v) => String(new Date(v).getTime())) : raw
    create.disabled = true
    try {
      await onCreate({
        q: q.value || (findTime.checked ? 'When can everyone make it?' : ''),
        opts,
        multi: multi.checked,
        open: open.checked,
        when: findTime.checked,
        closes: Date.now() + Number(closes.value),
      })
    } catch (err) {
      error.textContent =
        {
          'Question needed': 'What should we decide? Add a question.',
          'Two options needed': 'Add at least two different options.',
          'Not enough voters': 'Polls need at least two members on this version of Campfire.',
        }[err.message] ?? "Couldn't share that just now. Check the details and try again."
      create.disabled = false
    }
  })
  const toggle = (id, text, input) =>
    el('label', { class: 'row', for: id }, el('span', { class: 'row-main row-title', text }), input)
  root.replaceChildren(
    appBar({ title: 'Poll', onBack, actions: [create] }),
    page(
      el(
        'div',
        { class: 'compose-post plan-form' },
        el('label', { class: 'field' }, el('span', { text: 'Question' }), q),
        el('div', { class: 'field' }, el('span', { text: 'Options' }), optionsBox),
        el('button', {
          class: 'link',
          type: 'button',
          text: 'Add another option',
          onclick: addRow,
        }),
        toggle('poll-multi', 'People can pick more than one', multi),
        toggle('poll-open', 'Members can add options', open),
        el(
          'label',
          { class: 'row', for: 'poll-closes' },
          el('span', { class: 'row-main row-title', text: 'Closes after' }),
          closes,
        ),
        el('p', {
          class: 'section-note',
          text: 'Secret ballot: nobody, not even you, will see who voted what. Results show when the poll closes.',
        }),
        error,
      ),
    ),
  )
  q.focus()
}
