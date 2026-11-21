import { el } from './dom.js'

// Home: your friends (online dot, last message, bold when unread) and the pairing buttons.
// No fingerprint words here: they live behind ⓘ in each chat and in Settings.
export function renderHome(
  root,
  { contacts, groups, onAdd, onScan, onSettings, onOpen, onStartGroup, onOpenGroup },
) {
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

  const groupList = el(
    'ul',
    { class: 'contacts' },
    ...groups.map((g) =>
      el(
        'li',
        {
          class: g.unread ? 'contact unread' : 'contact',
          role: 'button',
          tabindex: '0',
          'aria-label': g.unread ? `${g.name}, unread` : g.name,
          onclick: () => onOpenGroup(g.id),
          onkeydown: (e) => (e.key === 'Enter' || e.key === ' ') && onOpenGroup(g.id),
        },
        el('span', { class: g.here ? 'dot on' : 'dot', 'aria-hidden': 'true' }),
        el(
          'div',
          { class: 'who' },
          el('p', { class: 'name', text: g.name }),
          g.preview ? el('p', { class: 'preview small', text: g.preview }) : '',
        ),
        el('span', { class: 'muted small', text: `${g.here}/${g.members - 1} here` }),
      ),
    ),
  )

  root.replaceChildren(
    el('h3', { class: 'section', text: 'Friends' }),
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
    el('h3', { class: 'section', text: 'Groups' }),
    groups.length
      ? groupList
      : el('p', {
          class: 'muted small',
          text: 'Groups form around a campfire: everyone together.',
        }),
    el('button', {
      class: 'btn btn-quiet',
      type: 'button',
      text: 'Start a group',
      onclick: onStartGroup,
    }),
    el('button', { class: 'link', type: 'button', text: 'Settings', onclick: onSettings }),
  )
}
