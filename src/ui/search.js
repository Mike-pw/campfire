// Search the messages kept on this phone. Nothing leaves the device: it's a filter over what
// you already have. Results open the conversation (or the group topic) they're from.
import { appBar, avatar, el, page, row, shortTime } from './dom.js'

export function renderSearch(root, { search, onOpen, onBack }) {
  const input = el('input', {
    id: 'search',
    type: 'search',
    placeholder: 'Search your messages',
    'aria-label': 'Search your messages',
    autocomplete: 'off',
    spellcheck: 'false',
  })
  const results = el('ul', { class: 'list' })
  const note = el('p', { class: 'section-note', text: 'Searches only what this phone keeps.' })
  let timer = null
  const run = () => {
    const q = input.value.trim()
    if (!q) {
      results.replaceChildren()
      note.textContent = 'Searches only what this phone keeps.'
      return
    }
    const found = search(q)
    note.textContent = found.length ? '' : 'Nothing found.'
    results.replaceChildren(
      ...found.map((r) =>
        row({
          lead: avatar(r.where, r.whereKey, { group: r.group }),
          title: r.where,
          subtitle: `${r.who}: ${r.text}`,
          meta: shortTime(r.ts),
          label: `${r.where}, ${r.who}: ${r.text}`,
          onclick: () => onOpen(r),
        }),
      ),
    )
  }
  input.addEventListener('input', () => {
    clearTimeout(timer)
    timer = setTimeout(run, 150)
  })
  root.replaceChildren(
    appBar({ title: 'Search', onBack }),
    page(el('div', { class: 'stack search-box' }, input), note, results),
  )
  input.focus()
}
