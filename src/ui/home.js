import { appBar, avatar, el, fab, iconButton, page, row, sheet, shortTime } from './dom.js'

// Home: one list of conversations (friends and groups), most recent first, like any chat app.
// Unread = bold + accent dot. No notifications anywhere. "+" opens the ways to connect.
export function renderHome(
  root,
  { contacts, groups, onAdd, onScan, onSettings, onOpen, onStartGroup, onOpenGroup },
) {
  const items = [
    ...contacts.map((c) => ({
      ts: c.ts ?? 0,
      node: row({
        lead: avatar(c.name, c.userId, { online: c.online }),
        title: c.name,
        subtitle: c.preview || (c.online ? 'Here now' : 'Say hi'),
        meta: c.ts ? shortTime(c.ts) : '',
        unread: c.unread,
        label: `${c.name}${c.online ? ', here' : ''}${c.unread ? ', unread' : ''}`,
        onclick: () => onOpen(c),
      }),
    })),
    ...groups.map((g) => ({
      ts: g.ts ?? 0,
      node: row({
        lead: avatar(g.name, g.id, { online: g.here > 0, square: true }),
        title: g.name,
        subtitle: g.preview || `${g.members} members`,
        meta: g.ts ? shortTime(g.ts) : '',
        unread: g.unread,
        label: `${g.name}, group${g.unread ? ', unread' : ''}`,
        onclick: () => onOpenGroup(g.id),
      }),
    })),
  ].sort((a, b) => b.ts - a.ts)

  const connect = () =>
    sheet([
      { text: 'Add a friend', hint: 'Show your code to someone next to you', onclick: onAdd },
      { text: 'Scan a code', hint: "Join a friend or a group you're with", onclick: onScan },
      { text: 'Start a group', hint: 'Everyone scans one code, together', onclick: onStartGroup },
    ])

  const empty = el(
    'div',
    { class: 'empty' },
    el('p', { class: 'empty-title', text: 'Gather round' }),
    el('p', {
      class: 'muted',
      text: 'Campfire connects people who meet in person. Messages go phone to phone and stay on your devices.',
    }),
    el('button', { class: 'btn', type: 'button', text: 'Add a friend', onclick: onAdd }),
    el('button', {
      class: 'btn btn-quiet',
      type: 'button',
      text: 'Start a group',
      onclick: onStartGroup,
    }),
    el('button', { class: 'link', type: 'button', text: 'Scan a code', onclick: onScan }),
  )

  root.replaceChildren(
    appBar({
      title: 'Campfire',
      lead: el('img', { class: 'brand', src: '/logo.svg', alt: '', width: '28', height: '28' }),
      actions: [iconButton('settings', 'Settings', onSettings)],
    }),
    page(items.length ? el('ul', { class: 'list' }, ...items.map((i) => i.node)) : empty),
    items.length ? fab('Add a friend, scan a code or start a group', connect) : '',
  )
}
