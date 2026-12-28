// Search everything this phone keeps: people, groups, plans, notes, polls and messages. Nothing
// leaves the device: it's a filter over what you already have. Results come in sections and open
// where they live; "back" returns here with the same search.
import { appBar, avatar, el, page, row, shortTime } from './dom.js'

let lastQuery = '' // kept while the app is open, so "back" from a result returns to it

// search(q) → [{ title, items: [{ avatar?: { name, key, group }, icon?, title, subtitle, ts?,
// open }] }]
// `query`: start with this (e.g. a #tag tapped in a note).
export function renderSearch(root, { search, onBack, query = null }) {
  if (query !== null) lastQuery = query
  const input = el('input', {
    id: 'search',
    type: 'search',
    placeholder: 'Search people, groups, plans, notes…',
    'aria-label': 'Search everything on this phone',
    autocomplete: 'off',
    spellcheck: 'false',
  })
  input.value = lastQuery
  const results = el('div', { class: 'search-results' })
  const idle = 'Finds people, groups, plans, notes, polls and messages. Only what this phone keeps.'
  const note = el('p', { class: 'section-note', text: idle })
  let timer = null
  const lead = (r) =>
    r.avatar
      ? avatar(r.avatar.name, r.avatar.key, { group: r.avatar.group })
      : el('span', { class: 'plan-icon', 'aria-hidden': 'true', text: r.icon ?? '•' })
  const run = () => {
    const q = input.value.trim()
    lastQuery = q
    if (!q) {
      results.replaceChildren()
      note.textContent = idle
      return
    }
    const sections = search(q)
    note.textContent = sections.length ? '' : 'Nothing found.'
    results.replaceChildren(
      ...sections.flatMap((s) => [
        el('p', { class: 'section-label', text: `${s.title} (${s.items.length})` }),
        el(
          'ul',
          { class: 'list' },
          ...s.items.slice(0, 50).map((r) =>
            row({
              lead: lead(r),
              title: r.title,
              subtitle: r.subtitle,
              meta: r.ts ? shortTime(r.ts) : '',
              label: `${s.title}: ${r.title}${r.subtitle ? `, ${r.subtitle}` : ''}`,
              onclick: () => r.open(),
            }),
          ),
        ),
      ]),
    )
  }
  input.addEventListener('input', () => {
    clearTimeout(timer)
    timer = setTimeout(run, 150)
  })
  root.replaceChildren(
    appBar({
      title: 'Search',
      onBack: () => {
        lastQuery = ''
        onBack()
      },
    }),
    page(el('div', { class: 'stack search-box' }, input), note, results),
  )
  run()
  input.focus()
}
