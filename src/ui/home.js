import { el } from './dom.js'

// Contacts (home): who you are, your friends with an online dot, and the pairing buttons.
export function renderHome(
  root,
  { name, words, contacts, onAdd, onScan, onChangeName, onNet, onOpen },
) {
  const list = contacts.length
    ? el(
        'ul',
        { class: 'contacts' },
        ...contacts.map((c) =>
          el(
            'li',
            {
              class: 'contact',
              role: 'button',
              tabindex: '0',
              onclick: () => onOpen(c),
              onkeydown: (e) => (e.key === 'Enter' || e.key === ' ') && onOpen(c),
            },
            el('span', { class: c.online ? 'dot on' : 'dot', 'aria-hidden': 'true' }),
            el(
              'div',
              { class: 'who' },
              el('p', { class: 'name', text: c.name }),
              el('p', { class: 'muted small', text: c.words }),
              c.preview ? el('p', { class: 'preview small', text: c.preview }) : '',
            ),
            el('span', { class: 'muted small', text: c.online ? 'here' : 'away' }),
          ),
        ),
      )
    : el('p', { class: 'muted', text: 'No friends yet. Pairing happens in person.' })

  root.replaceChildren(
    el(
      'section',
      { class: 'card stack' },
      el('p', { class: 'muted small', text: 'You' }),
      el('p', { class: 'name', text: name }),
      el('p', { class: 'words', text: words }),
      el('button', { class: 'link', type: 'button', text: 'Change name', onclick: onChangeName }),
    ),
    list,
    el(
      'div',
      { class: 'stack' },
      el('button', {
        class: 'btn',
        type: 'button',
        text: contacts.length ? 'Add friend' : 'Add your first friend',
        onclick: onAdd,
      }),
      el('button', {
        class: 'btn btn-quiet',
        type: 'button',
        text: 'Scan / paste code',
        onclick: onScan,
      }),
    ),
    el('button', { class: 'link', type: 'button', text: 'Connection details', onclick: onNet }),
  )
}
