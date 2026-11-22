// Shared notes (CAMPFIRE_V1.md 5.4 `list` / `items`): a mini doc anyone in the chat or group can
// add to. Lines written as "[ ] …" are to-dos with a checkbox anyone can tick (the newest tick
// wins); other lines are plain text. You can edit your own lines; anyone can remove a line.
import { TODO_PREFIX } from '../kinds.js'
import { appBar, el, page, row, sheet } from './dom.js'

export function listRow(l, onOpen, where = '') {
  const todos = l.items.filter((i) => i.todo)
  const open = todos.filter((i) => i.state === 'open').length
  const summary = todos.length
    ? `${open} to do · ${todos.length - open} done`
    : l.items.length
      ? `${l.items.length} ${l.items.length === 1 ? 'line' : 'lines'}`
      : 'Empty note'
  const isList = l.items.length > 0 && todos.length === l.items.length
  return row({
    lead: el('span', { class: 'plan-icon', 'aria-hidden': 'true', text: isList ? '☑️' : '📝' }),
    title: l.title,
    subtitle: [where, summary].filter(Boolean).join(' · '),
    label: `${isList ? 'List' : 'Note'}: ${l.title}`,
    onclick: () => onOpen(l.key),
  })
}

// `asList`: a shared list (lines start as to-dos) rather than a note (plain lines).
export function renderListForm(root, { initial = '', asList = false, onCreate, onBack }) {
  const title = el('input', {
    id: 'list-title',
    maxlength: '120',
    autocomplete: 'off',
    placeholder: asList ? 'Groceries, set list, to-dos…' : 'Trip ideas, band notes…',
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
        err.message === 'Title needed' ? 'Give the note a name.' : "Couldn't create it just now."
      create.disabled = false
    }
  })
  root.replaceChildren(
    appBar({
      title: initial ? 'Rename' : asList ? 'Shared list' : 'Shared note',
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
          text: 'Everyone here can add lines. Make a line a to-do and anyone can tick it off.',
        }),
        error,
      ),
    ),
  )
  title.focus()
}

export function renderList(
  root,
  { me, getList, nameOf, onAdd, onMark, onEdit, onRename, onClose, onBack, asList = null },
) {
  const lines = el('ul', { class: 'list card list-items' })
  const titleEl = el('h2', { class: 'post-title big' })
  const input = el('input', {
    id: 'list-add',
    maxlength: '196',
    autocomplete: 'off',
    placeholder: 'Add a line',
    'aria-label': 'Add a line',
  })
  // Add as a to-do (checkbox) or a plain line.
  const todo = el('input', { id: 'list-todo', type: 'checkbox', 'aria-label': 'As a to-do' })
  // New lines start as to-dos in a list, plain in a note (whichever this mostly is).
  const first = getList()
  todo.checked =
    asList ??
    (first?.items.length
      ? first.items.filter((i) => i.todo).length * 2 >= first.items.length
      : false)
  const error = el('p', { class: 'error', role: 'alert' })
  let editing = null // iid of my line being edited
  const form = el(
    'form',
    { class: 'list-add' },
    el('label', { class: 'todo-toggle', for: 'list-todo' }, todo, el('span', { text: 'To-do' })),
    input,
    el('button', { class: 'btn btn-small', type: 'submit', text: 'Add' }),
  )
  form.addEventListener('submit', async (e) => {
    e.preventDefault()
    error.textContent = ''
    const text = input.value.trim()
    if (!text) return
    const full = todo.checked ? `${TODO_PREFIX}${text}` : text
    try {
      if (editing) await onEdit(editing, full)
      else await onAdd(full)
      editing = null
      form.querySelector('button[type=submit]').textContent = 'Add'
      input.value = ''
      input.focus()
    } catch (err) {
      error.textContent =
        err.message === 'List full'
          ? "You've added as many lines as one person can (100)."
          : "Couldn't save that just now."
    }
  })
  const more = el('button', {
    class: 'link',
    type: 'button',
    text: 'Note options',
    onclick: () => {
      const l = getList()
      if (!l || l.author !== me) return
      sheet([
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
  const lineMenu = (it) =>
    sheet([
      ...(it.by === me
        ? [
            {
              text: 'Edit',
              onclick: () => {
                editing = it.key.slice(23)
                todo.checked = it.todo
                input.value = it.body
                form.querySelector('button[type=submit]').textContent = 'Save'
                input.focus()
              },
            },
          ]
        : []),
      { text: 'Remove', onclick: () => onMark(it.key, 'gone').catch(() => {}) },
    ])
  let shown = ''
  const refresh = () => {
    const l = getList()
    if (!l) {
      lines.replaceChildren(el('li', { class: 'row-empty', text: 'This note is no longer here.' }))
      return
    }
    const sig = JSON.stringify([l.title, l.items])
    if (sig === shown) return
    shown = sig
    titleEl.textContent = l.title
    more.hidden = l.author !== me
    lines.replaceChildren(
      ...(l.items.length
        ? l.items.map((it) => {
            const by = it.by !== me ? el('p', { class: 'row-sub', text: nameOf(it.by) }) : ''
            const text = el(
              'div',
              { class: 'row-main' },
              el('p', { class: 'row-title', text: it.body }),
              by,
            )
            text.addEventListener('click', () => lineMenu(it))
            if (!it.todo) {
              return el('li', { class: 'row list-item note-line' }, text)
            }
            const box = el('input', { type: 'checkbox', 'aria-label': it.body })
            box.checked = it.state === 'done'
            box.addEventListener('change', () =>
              onMark(it.key, box.checked ? 'done' : 'open').catch(() => {}),
            )
            return el(
              'li',
              { class: `row list-item${it.state === 'done' ? ' done' : ''}` },
              box,
              text,
            )
          })
        : [el('li', { class: 'row-empty', text: 'Nothing here yet. Add the first line.' })]),
    )
  }
  root.replaceChildren(
    appBar({ title: todo.checked ? 'List' : 'Note', onBack }),
    page(el('div', { class: 'plan-full' }, titleEl, more), form, error, lines),
  )
  refresh()
  input.focus()
  return refresh
}
