// "Just me": personal plans, notes and lists. Kept encrypted on this phone, never sent to anyone,
// and never deleted by the "Keep messages for" setting.
import { appBar, avatar, el, page, sheet } from './dom.js'
import { capsuleRow } from './capsule.js'
import { listRow } from './lists.js'
import { planRow } from './plans.js'

export function renderJustMe(
  root,
  {
    name,
    getPlans,
    getLists,
    getCapsules = () => [],
    onOpenPlan,
    onOpenList,
    onOpenCapsule,
    onNewPlan,
    onNewList,
    onNewCapsule,
    onBack,
  },
) {
  const body = el('div')
  const add = () =>
    sheet([
      { text: 'Event', hint: 'A day, a time, a place: for your calendar', onclick: onNewPlan },
      {
        text: 'Special day',
        hint: 'Birthdays, anniversaries, holidays: every year',
        onclick: () => onNewPlan('special'),
      },
      { text: 'Time capsule', hint: 'A note to your future self', onclick: onNewCapsule },
      {
        text: 'Note',
        hint: 'Plain text: anything to write down',
        onclick: () => onNewList(false),
      },
      { text: 'List', hint: 'Groceries, to-dos', onclick: () => onNewList(true) },
    ])
  let shown = ''
  const refresh = () => {
    const plans = getPlans()
    const lists = getLists()
    const caps = getCapsules()
    const sig = JSON.stringify([
      caps.map((c) => [c.key, c.opens]),
      plans.map((p) => [p.key, p.title, p.start]),
      lists.map((l) => [l.key, l.title, l.items]),
    ])
    if (sig === shown) return
    shown = sig
    body.replaceChildren(
      el(
        'div',
        { class: 'hero' },
        avatar(name, name),
        el('p', { class: 'hero-title', text: 'Personal' }),
      ),
      el('p', {
        class: 'section-note',
        text: 'Only for you: kept encrypted on this phone, never sent to anyone.',
      }),
      plans.length ? el('p', { class: 'section-label', text: 'Events' }) : '',
      plans.length
        ? el('ul', { class: 'list card' }, ...plans.map((p) => planRow(p, onOpenPlan)))
        : '',
      lists.length ? el('p', { class: 'section-label', text: 'Notes' }) : '',
      lists.length
        ? el('ul', { class: 'list card' }, ...lists.map((l) => listRow(l, onOpenList)))
        : '',
      caps.length ? el('p', { class: 'section-label', text: 'Time capsules' }) : '',
      caps.length
        ? el('ul', { class: 'list card' }, ...caps.map((c) => capsuleRow(c, onOpenCapsule)))
        : '',
      !plans.length && !lists.length && !caps.length
        ? el(
            'div',
            { class: 'empty' },
            el('p', { class: 'muted', text: 'Nothing here yet. Add a plan, a note or a list.' }),
          )
        : '',
      el(
        'div',
        { class: 'stack padded' },
        el('button', { class: 'btn', type: 'button', text: 'Add', onclick: add }),
      ),
    )
  }
  root.replaceChildren(appBar({ title: 'Personal', onBack }), page(body))
  refresh()
  return refresh
}
