import { appBar, avatar, el, fab, iconButton, page, row, sheet, shortTime } from './dom.js'
import { findRow } from './findday.js'
import { dueLabel, listRow } from './lists.js'
import { planRow } from './plans.js'
import { pollRow } from './polls.js'

// The Plans tab, by when.
const PLAN_SECTIONS = [
  ['now', 'Happening now'],
  ['today', 'Today'],
  ['week', 'This week'],
  ['later', 'Later'],
]

// Home tabs: conversations first; then everything of one kind across all of them.
const TABS = [
  ['chats', 'Chats'],
  ['plans', 'Plans'],
  ['notes', 'Notes'],
  ['polls', 'Polls'],
]

// Home: tabs. Chats = "Just me" + conversations (friends and groups), most recent first, like any
// chat app. Plans / Notes / Polls = everything of that kind, across every conversation,
// labelled with where it lives. Unread = bold + accent dot. No notifications anywhere.
export function renderHome(
  root,
  {
    contacts,
    groups,
    invites = [],
    intros = [],
    moveAlerts = [], // someone says this phone's person moved: [{ key, where }]
    onNotMe,
    onItWasMe,
    onMeet,
    onDismissIntro,
    onAdd,
    onScan,
    onSettings,
    onOpen,
    onStartGroup,
    onNew, // (what, kind): + on Plans / Notes / Polls
    canPoll = false, // in at least one group
    onOpenGroup,
    onJoinInvite,
    onDismissInvite,
    onSearch,
    update = false,
    onUpdate,
    onLaterUpdate,
    tab = 'chats',
    onTab,
    me = null, // { name, userId } for the "Just me" row
    onJustMe,
    plans = { now: [], today: [], week: [], later: [] }, // each [{ e, where, open }]
    finds = [], // open "Find a day"s: [{ f, where, open }]
    notes = [], // [{ l, where, open }]
    due = [], // list lines due today or earlier (D7): [{ list, item, where, open }]
    polls = [], // [{ p, where, open }]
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

  // + does what the tab is about.
  const plusFor = (t) => {
    if (t === 'plans') {
      return fab('New plan', () =>
        sheet([
          {
            text: "Let's meet",
            hint: 'A day, a time, a place',
            onclick: () => onNew('plan', 'meet'),
          },
          { text: 'Come by', hint: 'Happening now', onclick: () => onNew('plan', 'comeby') },
          {
            text: 'Find a day',
            hint: 'Everyone marks which days work',
            onclick: () => onNew('plan', 'find'),
          },
          {
            text: 'Special day',
            hint: 'Birthdays, anniversaries: every year',
            onclick: () => onNew('plan', 'special'),
          },
        ]),
      )
    }
    if (t === 'notes') {
      return fab('New note', () =>
        sheet([
          { text: 'Note', hint: 'Anything to write down', onclick: () => onNew('note', 'note') },
          {
            text: 'List',
            hint: 'Groceries, to-dos, who brings what',
            onclick: () => onNew('note', 'list'),
          },
          {
            text: 'Wish list',
            hint: 'In a group: others mark what they’re getting',
            onclick: () => onNew('note', 'wish'),
          },
          {
            text: 'Asks & offers',
            hint: 'In a group: borrow, lend, give, help',
            onclick: () => onNew('note', 'asks'),
          },
          {
            text: 'Time capsule',
            hint: 'Sealed now, opened on a date',
            onclick: () => onNew('note', 'capsule'),
          },
        ]),
      )
    }
    if (t === 'polls') return canPoll ? fab('New poll', () => onNew('poll')) : ''
    return fab('Add a friend, scan a code or start a group', connect)
  }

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

  // "That's not me": a friend's phone or a group says I moved to a new phone.
  const moveCards = moveAlerts.map((a) =>
    el(
      'div',
      { class: 'card invite' },
      el('p', {}, el('strong', { text: `${a.where} says you moved to a new phone` })),
      el('p', {
        class: 'muted small',
        text: 'If you didn’t, someone may be pretending to be you. Saying so undoes it.',
      }),
      el(
        'div',
        { class: 'invite-actions' },
        el('button', {
          class: 'btn btn-small',
          type: 'button',
          text: 'That’s not me',
          onclick: () => onNotMe(a),
        }),
        el('button', {
          class: 'link',
          type: 'button',
          text: 'It was me',
          onclick: () => onItWasMe(a),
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

  const hasAnything = items.length || embers.length
  const tabs = hasAnything
    ? el(
        'div',
        { class: 'chips', role: 'tablist', 'aria-label': 'Show' },
        ...TABS.map(([key, label]) =>
          el('button', {
            class: key === tab ? 'chip on' : 'chip',
            type: 'button',
            role: 'tab',
            'aria-selected': String(key === tab),
            text: label,
            onclick: () => onTab(key),
          }),
        ),
      )
    : ''
  const justMe = me
    ? el(
        'ul',
        { class: 'list' },
        row({
          lead: avatar(me.name, me.userId),
          title: 'Personal',
          subtitle: 'Your own plans, notes and lists',
          label: 'Personal: your own plans, notes and lists',
          onclick: onJustMe,
        }),
      )
    : ''
  const emptyTab = (text) => el('div', { class: 'empty' }, el('p', { class: 'muted', text }))
  // A due line: "☐ Pack pans · Due today · Move Grandma, in Family".
  const dueRow = (x) =>
    row({
      lead: el('span', {
        class: 'plan-icon',
        'aria-hidden': 'true',
        text: x.item.star ? '⭐' : '☐',
      }),
      title: x.item.body,
      subtitle: [`Due ${dueLabel(x.item.due)}`, x.list.title, x.where].filter(Boolean).join(' · '),
      label: `${x.item.body}, due ${dueLabel(x.item.due)}, in ${x.list.title}`,
      onclick: x.open,
    })
  const byKind = {
    plans: () => {
      const parts = [
        ...(finds.length
          ? [
              el('p', { class: 'section-label', text: 'Finding a day' }),
              el('ul', { class: 'list' }, ...finds.map((x) => findRow(x.f, x.open, x.where))),
            ]
          : []),
        ...PLAN_SECTIONS.filter(([k]) => plans[k].length || (k === 'today' && due.length)).flatMap(
          ([k, label]) => [
            el('p', { class: 'section-label', text: label }),
            el(
              'ul',
              { class: 'list' },
              ...plans[k].map((x) => planRow(x.e, x.open, x.where)),
              ...(k === 'today' ? due.map(dueRow) : []),
            ),
          ],
        ),
      ]
      return parts.length
        ? el('div', {}, ...parts)
        : emptyTab('No plans coming up. Make one with + in a chat, a group or Personal.')
    },
    notes: () =>
      notes.length
        ? el('ul', { class: 'list' }, ...notes.map((x) => listRow(x.l, x.open, x.where)))
        : emptyTab('No notes yet. Make one with + in a chat, a group or Personal.'),
    polls: () =>
      polls.length
        ? el('ul', { class: 'list' }, ...polls.map((x) => pollRow(x.p, x.open, x.where)))
        : emptyTab('No polls yet. Groups can decide things together with a secret-ballot poll.'),
  }
  // On the Chats tab: what's on now and later today, so nobody has to go looking.
  const soon = [...plans.now, ...plans.today]
  const nowStrip =
    soon.length || due.length
      ? el(
          'div',
          { class: 'now-strip' },
          el('p', { class: 'section-label', text: plans.now.length ? 'Now & today' : 'Today' }),
          el(
            'ul',
            { class: 'list' },
            ...soon.slice(0, 4).map((x) => planRow(x.e, x.open, x.where)),
            ...due.slice(0, 3).map(dueRow),
          ),
        )
      : ''
  const chats = [
    nowStrip,
    justMe,
    ...moveCards,
    ...introCards,
    ...inviteCards,
    hasAnything ? el('ul', { class: 'list' }, ...items.map((i) => i.node)) : empty,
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
  ]

  root.replaceChildren(
    appBar({
      title: 'Campfire',
      lead: el('img', { class: 'brand', src: '/logo.svg', alt: '', width: '28', height: '28' }),
      actions: [
        ...(hasAnything ? [iconButton('search', 'Search everything', onSearch)] : []),
        iconButton('settings', 'Settings', onSettings),
      ],
    }),
    page(updateCard, tabs, ...(tab === 'chats' || !hasAnything ? chats : [byKind[tab]()])),
    hasAnything ? plusFor(tab) : '',
  )
}
