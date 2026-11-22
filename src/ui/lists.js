// Shared lists (CAMPFIRE_V1.md 5.4 `list` / `items`): groceries, to-dos, set lists. Anyone in the
// chat or group can add and tick; the newest tick by anyone wins.
import { appBar, el, page, row, sheet } from './dom.js'

export function listRow(l, onOpen) {
  const open = l.items.filter((i) => i.state === 'open').length
  return row({
    lead: el('span', { class: 'plan-icon', 'aria-hidden': 'true', text: '📝' }),
    title: l.title,
    subtitle: l.items.length ? `${open} to do · ${l.items.length - open} done` : 'Empty list',
    label: `List: ${l.title}`,
    onclick: () => onOpen(l.key),
  })
}

export function renderListForm(root, { initial = '', onCreate, onBack }) {
  const title = el('input', {
    id: 'list-title',
    maxlength: '120',
    autocomplete: 'off',
    placeholder: 'Groceries, set list, to-dos…',
  })
  title.value = initial
  const error = el('p', { class: 'error', role: 'alert' })
  const create = el('button', {
    class: 'btn btn-small',
    type: 'button',
    text: initial ? 'Save' : 'Create',
  })
  create.addEventListener('click', async () => {
    error.textContent = ''
    create.disabled = true
    try {
      await onCreate(title.value)
    } catch (err) {
      error.textContent =
        err.message === 'Title needed' ? 'Give the list a name.' : "Couldn't create it just now."
      create.disabled = false
    }
  })
  root.replaceChildren(
    appBar({ title: initial ? 'Rename list' : 'Shared list', onBack, actions: [create] }),
    page(
      el(
        'div',
        { class: 'compose-post' },
        el('label', { class: 'field' }, el('span', { text: 'Name' }), title),
        error,
      ),
    ),
  )
  title.focus()
}

export function renderList(
  root,
  { me, getList, nameOf, onAdd, onMark, onRename, onClose, onBack },
) {
  const items = el('ul', { class: 'list card list-items' })
  const titleEl = el('h2', { class: 'post-title big' })
  const input = el('input', {
    id: 'list-add',
    maxlength: '200',
    autocomplete: 'off',
    placeholder: 'Add an item',
    'aria-label': 'Add an item',
  })
  const error = el('p', { class: 'error', role: 'alert' })
  const form = el(
    'form',
    { class: 'list-add' },
    input,
    el('button', { class: 'btn btn-small', type: 'submit', text: 'Add' }),
  )
  form.addEventListener('submit', async (e) => {
    e.preventDefault()
    error.textContent = ''
    if (!input.value.trim()) return
    try {
      await onAdd(input.value)
      input.value = ''
      input.focus()
    } catch (err) {
      error.textContent =
        err.message === 'List full'
          ? "You've added as many items as one person can (100)."
          : "Couldn't add that just now."
    }
  })
  const more = el('button', {
    class: 'link',
    type: 'button',
    text: 'List options',
    onclick: () => {
      const l = getList()
      if (!l || l.author !== me) return
      sheet([
        { text: 'Rename', onclick: () => onRename(l) },
        {
          text: 'Remove this list',
          hint: 'For everyone in this conversation',
          onclick: () =>
            onClose()
              .then(onBack)
              .catch(() => {}),
        },
      ])
    },
  })
  let shown = ''
  const refresh = () => {
    const l = getList()
    if (!l) {
      items.replaceChildren(el('li', { class: 'row-empty', text: 'This list is no longer here.' }))
      return
    }
    const sig = JSON.stringify([l.title, l.items])
    if (sig === shown) return
    shown = sig
    titleEl.textContent = l.title
    more.hidden = l.author !== me
    items.replaceChildren(
      ...(l.items.length
        ? l.items.map((it) => {
            const box = el('input', { type: 'checkbox', 'aria-label': it.text })
            box.checked = it.state === 'done'
            box.addEventListener('change', () =>
              onMark(it.key, box.checked ? 'done' : 'open').catch(() => {}),
            )
            return el(
              'li',
              { class: `row list-item${it.state === 'done' ? ' done' : ''}` },
              box,
              el(
                'div',
                { class: 'row-main' },
                el('p', { class: 'row-title', text: it.text }),
                it.by !== me ? el('p', { class: 'row-sub', text: nameOf(it.by) }) : '',
              ),
              el('button', {
                class: 'link',
                type: 'button',
                text: 'Remove',
                'aria-label': `Remove ${it.text}`,
                onclick: () => onMark(it.key, 'gone').catch(() => {}),
              }),
            )
          })
        : [el('li', { class: 'row-empty', text: 'Nothing on the list yet.' })]),
    )
  }
  root.replaceChildren(
    appBar({ title: 'List', onBack }),
    page(el('div', { class: 'plan-full' }, titleEl, more), form, error, items),
  )
  refresh()
  input.focus()
  return refresh
}
