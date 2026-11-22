import { appBar, avatar, el, fab, iconButton, page, row, sheet, shortTime } from './dom.js'

// Home: one list of conversations (friends and groups), most recent first, like any chat app.
// Unread = bold + accent dot. No notifications anywhere. "+" opens the ways to connect.
export function renderHome(
  root,
  {
    contacts,
    groups,
    invites = [],
    intros = [],
    onMeet,
    onDismissIntro,
    onAdd,
    onScan,
    onSettings,
    onOpen,
    onStartGroup,
    onOpenGroup,
    onJoinInvite,
    onDismissInvite,
    onSearch,
    update = false,
    onUpdate,
    onLaterUpdate,
  },
) {
  // Embers: friends you haven't talked to in a while, folded away (never dropped).
  const embers = contacts.filter((c) => c.ember)
  const items = [
    ...contacts
      .filter((c) => !c.ember)
      .map((c) => ({
        ts: c.ts ?? 0,
        node: row({
          lead: avatar(c.name, c.userId),
          title: c.name,
          subtitle: c.preview || 'Say hi',
          meta: c.ts ? shortTime(c.ts) : '',
          unread: c.unread,
          label: `${c.name}${c.unread ? ', unread' : ''}`,
          onclick: () => onOpen(c),
        }),
      })),
    ...groups.map((g) => ({
      ts: g.ts ?? 0,
      node: row({
        lead: avatar(g.name, g.id, { group: true }),
        title: g.name,
        subtitle: `${g.mentioned ? '@ ' : ''}${g.preview || `${g.members} members`}`,
        meta: g.ts ? shortTime(g.ts) : '',
        unread: g.unread,
        label: `${g.name}, group${g.mentioned ? ', you were mentioned' : ''}${g.unread ? ', unread' : ''}`,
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

  // Introductions from friends you met in person: "Sam wants you to meet Alex".
  const introCards = intros.map((i) =>
    el(
      'div',
      { class: 'card invite' },
      el(
        'p',
        {},
        el('strong', { text: i.fromName }),
        ' wants you to meet ',
        el('strong', { text: i.name }),
      ),
      el('p', {
        class: 'muted small',
        text: `They'll show as "introduced by ${i.fromName}", not met in person. Compare words when you do meet.`,
      }),
      el(
        'div',
        { class: 'invite-actions' },
        el('button', {
          class: 'btn btn-small',
          type: 'button',
          text: 'Meet',
          onclick: () => onMeet(i.iid),
        }),
        el('button', {
          class: 'link',
          type: 'button',
          text: 'Not now',
          onclick: () => onDismissIntro(i.iid),
        }),
      ),
    ),
  )

  // Invites from friends you met in person: "Sam invited you to Hikers".
  const inviteCards = invites.map((inv) =>
    el(
      'div',
      { class: 'card invite' },
      el(
        'p',
        {},
        el('strong', { text: inv.fromName }),
        ` invited you to `,
        el('strong', { text: inv.groupName }),
      ),
      el(
        'div',
        { class: 'invite-actions' },
        el('button', {
          class: 'btn btn-small',
          type: 'button',
          text: 'Join',
          onclick: () => onJoinInvite(inv.id),
        }),
        el('button', {
          class: 'link',
          type: 'button',
          text: 'Not now',
          onclick: () => onDismissInvite(inv.id),
        }),
      ),
    ),
  )

  // A newer Android app is out: the phone's browser downloads it, Android asks before installing,
  // and everything you have stays (same app, same signature).
  const updateCard = update
    ? el(
        'div',
        { class: 'card invite' },
        el('p', {}, el('strong', { text: 'A new Campfire app is ready' })),
        el('p', { class: 'muted small', text: 'Your friends and messages stay as they are.' }),
        el(
          'div',
          { class: 'invite-actions' },
          el('button', {
            class: 'btn btn-small',
            type: 'button',
            text: 'Update',
            onclick: onUpdate,
          }),
          el('button', { class: 'link', type: 'button', text: 'Later', onclick: onLaterUpdate }),
        ),
      )
    : ''

  root.replaceChildren(
    appBar({
      title: 'Campfire',
      lead: el('img', { class: 'brand', src: '/logo.svg', alt: '', width: '28', height: '28' }),
      actions: [
        ...(items.length || embers.length
          ? [iconButton('search', 'Search your messages', onSearch)]
          : []),
        iconButton('settings', 'Settings', onSettings),
      ],
    }),
    page(
      updateCard,
      ...introCards,
      ...inviteCards,
      items.length || embers.length
        ? el('ul', { class: 'list' }, ...items.map((i) => i.node))
        : empty,
      embers.length
        ? el(
            'details',
            { class: 'embers' },
            el('summary', { class: 'section-label', text: `Embers (${embers.length})` }),
            el('p', {
              class: 'section-note',
              text: "Friends you haven't talked to in a while. Say hi any time: they're still here.",
            }),
            el(
              'ul',
              { class: 'list' },
              ...embers.map((c) =>
                row({
                  lead: avatar(c.name, c.userId),
                  title: c.name,
                  subtitle: c.preview || 'Say hi',
                  label: `${c.name}, ember`,
                  onclick: () => onOpen(c),
                }),
              ),
            ),
          )
        : '',
    ),
    items.length || embers.length ? fab('Add a friend, scan a code or start a group', connect) : '',
  )
}
