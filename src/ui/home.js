import { el } from './dom.js'

// Home: your friends (online dot, last message, bold when unread) and the pairing buttons.
// No fingerprint words here: they live behind ⓘ in each chat and in Settings.
export function renderHome(root, { contacts, onAdd, onScan, onSettings, onOpen }) {
  const list = contacts.length
    ? el(
        'ul',
        { class: 'contacts' },
        ...contacts.map((c) =>
          el(
            'li',
            {
              class: c.unread ? 'contact unread' : 'contact',
              role: 'button',
              tabindex: '0',
              'aria-label': c.unread ? `${c.name}, unread` : c.name,
              onclick: () => onOpen(c),
              onkeydown: (e) => (e.key === 'Enter' || e.key === ' ') && onOpen(c),
            },
            el('span', { class: c.online ? 'dot on' : 'dot', 'aria-hidden': 'true' }),
            el(
              'div',
              { class: 'who' },
              el('p', { class: 'name', text: c.name }),
              c.preview ? el('p', { class: 'preview small', text: c.preview }) : '',
            ),
            el('span', { class: 'muted small', text: c.online ? 'here' : 'away' }),
          ),
        ),
      )
    : el('p', { class: 'muted', text: 'No friends yet. Pairing happens in person.' })

  root.replaceChildren(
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
        text: 'Scan a code',
        onclick: onScan,
      }),
    ),
    el('button', { class: 'link', type: 'button', text: 'Settings', onclick: onSettings }),
  )
}
