// "Surprise for…" screens (surprise.js): start a space for someone, and the space itself, where
// everyone but them plans a party, chips in for a gift, or keeps a list.
import { chipRow } from './chipin.js'
import { appBar, el, fab, page, row, sheet } from './dom.js'
import { listRow } from './lists.js'
import { planRow } from './plans.js'

const day = (ms) =>
  new Date(ms).toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'short' })

export function surpriseRow(s, onOpen) {
  return row({
    lead: el('span', { class: 'plan-icon', 'aria-hidden': 'true', text: '🎁' }),
    title: s.forMe ? 'A surprise for you!' : `Surprise for ${s.forName}`,
    subtitle: s.revealed ? 'Revealed' : `Hidden from ${s.forName} until after ${day(s.until)}`,
    label: s.forMe ? 'A surprise for you' : `Surprise for ${s.forName}`,
    onclick: () => onOpen(s),
  })
}

export function renderSurpriseForm(root, { people, tooBig, onCreate, onBack }) {
  const who = el(
    'select',
    { id: 'surprise-for', class: 'row-select' },
    ...people.map((p) => el('option', { value: p.userId, text: p.name })),
  )
  const pad = (n) => String(n).padStart(2, '0')
  const later = new Date(Date.now() + 30 * 86_400_000)
  const until = el('input', {
    id: 'surprise-until',
    type: 'date',
    value: `${later.getFullYear()}-${pad(later.getMonth() + 1)}-${pad(later.getDate())}`,
  })
  const error = el('p', { class: 'error', role: 'alert' })
  const create = el('button', { class: 'btn btn-small', type: 'button', text: 'Start' })
  create.addEventListener('click', async () => {
    error.textContent = ''
    // Hidden through that whole day; revealed after it.
    const end = new Date(`${until.value}T23:59:59`).getTime()
    if (Number.isNaN(end) || end < Date.now()) return (error.textContent = 'Pick a day ahead.')
    create.disabled = true
    try {
      await onCreate({ forId: who.value, until: end })
    } catch (err) {
      error.textContent =
        err.message === 'Too many'
          ? 'Surprises work in groups of up to 30.'
          : "Couldn't start it just now."
      create.disabled = false
    }
  })
  root.replaceChildren(
    appBar({ title: 'Surprise for…', onBack, actions: [create] }),
    page(
      el(
        'div',
        { class: 'compose-post plan-form' },
        el(
          'label',
          { class: 'row', for: 'surprise-for' },
          el('span', { class: 'row-main row-title', text: 'Who’s it for?' }),
          who,
        ),
        el('label', { class: 'field' }, el('span', { text: 'Reveal after' }), until),
        el('p', {
          class: 'section-note',
          text: 'A hidden space for a party, a gift, a plan. Everyone else in this group can see it and add to it; they can’t until after that day. Then it opens for them too: nothing stays hidden.',
        }),
        tooBig
          ? el('p', { class: 'section-note', text: 'Surprises work in groups of up to 30.' })
          : '',
        error,
      ),
    ),
  )
}

export function renderSpace(
  root,
  {
    forName,
    forMe,
    getSpace,
    getPlans,
    getLists,
    getChips,
    onOpenPlan,
    onOpenList,
    onOpenChip,
    onNew,
    onBack,
  },
) {
  const body = el('div')
  let shown = ''
  const refresh = () => {
    const sp = getSpace()
    const plans = getPlans()
    const lists = getLists()
    const chips = getChips()
    const sig = JSON.stringify([
      sp?.until,
      sp?.revealed,
      plans.map((p) => [p.key, p.title, p.start, p.answers]),
      lists.map((l) => [l.key, l.title, l.items]),
      chips.map((c) => [c.key, c.total]),
    ])
    if (sig === shown) return
    shown = sig
    const section = (label, rows) =>
      rows.length
        ? [
            el('p', { class: 'section-label', text: label }),
            el('ul', { class: 'list card' }, ...rows),
          ]
        : []
    body.replaceChildren(
      el(
        'div',
        { class: 'plan-full' },
        el('h2', {
          class: 'post-title big',
          text: forMe ? '🎁 A surprise for you!' : `🎁 Surprise for ${forName}`,
        }),
        el('p', {
          class: 'section-note',
          text: !sp
            ? ''
            : sp.revealed
              ? 'Revealed: everyone can see it now.'
              : `Hidden from ${forName} until after ${day(sp.until)}. Everyone else in the group can see this.`,
        }),
      ),
      ...section(
        'Events',
        plans.map((p) => planRow(p, onOpenPlan)),
      ),
      ...section(
        'Chipping in',
        chips.map((c) => chipRow(c, onOpenChip)),
      ),
      ...section(
        'Notes',
        lists.map((l) => listRow(l, onOpenList)),
      ),
      plans.length + lists.length + chips.length
        ? ''
        : el(
            'div',
            { class: 'empty' },
            el('p', {
              class: 'muted',
              text: 'Nothing here yet. Add a plan, a chip-in or a note with +.',
            }),
          ),
    )
  }
  root.replaceChildren(
    appBar({ title: 'Surprise', onBack }),
    page(body),
    forMe
      ? ''
      : fab('Add to the surprise', () =>
          sheet([
            { text: "Let's meet", hint: 'The party, the dinner…', onclick: () => onNew('plan') },
            { text: 'Chip in', hint: 'Go in together on a gift', onclick: () => onNew('chip') },
            { text: 'List', hint: 'Ideas, who brings what', onclick: () => onNew('list') },
            { text: 'Note', hint: 'Anything to keep between you', onclick: () => onNew('note') },
          ]),
        ),
  )
  refresh()
  return refresh
}
