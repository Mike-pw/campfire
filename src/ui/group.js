// Group screens, like a noticeboard: posts newest first, each with "🙏 Helpful" / "⚠️ Not sure"
// (about the information, never a ranking), a post page with comments, a new post page.
// All user text goes through textContent (el()).
import { heldMoveCard } from './heldmove.js'
import { MAX_COMMENT, MAX_TITLE, MAX_TOPIC_TEXT, SEND_INTERVAL_MS } from '../config.js'
import {
  appBar,
  avatar,
  composerBar,
  el,
  fab,
  icon,
  iconButton,
  page,
  richText,
  row,
  sheet,
} from './dom.js'
import { REACTIONS } from '../kinds.js'
import { planRow } from './plans.js'
import { chipRow } from './chipin.js'
import { capsuleRow } from './capsule.js'
import { drawRow } from './draws.js'
import { surpriseRow } from './surprise.js'
import { findRow } from './findday.js'
import { listRow } from './lists.js'
import { pollRow } from './polls.js'

const ago = (ts, now = Date.now()) => {
  const m = Math.round((now - ts) / 60000)
  if (m < 1) return 'now'
  if (m < 60) return `${m}m`
  const h = Math.round(m / 60)
  if (h < 24) return `${h}h`
  return `${Math.round(h / 24)}d`
}
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`

// Two plain signals about a post's information, not its author: "🙏 Helpful" and "⚠️ Not sure".
// Tap again to take yours back. Totals only (never who); they never reorder anything.
function signals({ up, down, mine, onVote, onDoubt = null, small = false }) {
  const chip = (v, mark, label, count) =>
    el('button', {
      class: `signal${mine === v ? ' on' : ''}${small ? ' small' : ''}`,
      type: 'button',
      'aria-pressed': String(mine === v),
      'aria-label': `${label}${count ? `, ${count}` : ''}`,
      text: `${mark} ${small ? '' : `${label} `}${count || ''}`.trim(),
      onclick: (e) => {
        e.stopPropagation()
        onVote(mine === v ? 0 : v)
        if (v === -1 && mine !== -1) onDoubt?.()
      },
    })
  return el(
    'div',
    { class: 'signals' },
    chip(1, '🙏', 'Helpful', up),
    chip(-1, '⚠️', 'Not sure', down),
  )
}

// A group page's tabs (remembered while the app is open).
const GROUP_TABS = [
  ['posts', 'Posts'],
  ['plans', 'Plans'],
  ['notes', 'Notes'],
  ['more', 'More'],
]
let groupTab = 'posts'

// Several people doubt it, and more doubt it than find it helpful: say so, gently.
const doubted = (t) => t.down >= 2 && t.down > t.up

// Post list. Returns refresh().
export function renderGroup(
  root,
  {
    group,
    getCircle = () => ({ type: 'open' }),
    onSeal = () => {},
    onRemoveEnded = () => {},
    getMemberCount,
    getTopics,
    myVote,
    nameOf,
    onVote,
    onNewTopic,
    onOpenTopic,
    getPlans = () => [],
    getFinds = () => [],
    onOpenFind,
    getChips = () => [],
    onOpenChip,
    onOpenPlan,
    onNewPlan,
    getLists = () => [],
    onOpenList,
    onNewList,
    getPolls = () => [],
    getDraws = () => [],
    onOpenDraw,
    getSurprises = () => [],
    onOpenSurprise,
    getPins = () => [], // [{ title, what, open }]
    getCapsules = () => [],
    onOpenCapsule,
    onOpenPoll,
    onNewPoll,
    onInfo,
    onBack,
    getHeldMoves = () => [], // members' moves I'm holding: [{ from, name, claims }]
    onSwitchMove, // (from, to)
  },
) {
  const status = el('p', {})
  const list = el('ol', { class: 'posts' })
  // "Upcoming": the group's plans, soonest first, above the posts.
  const upcoming = el('div', { class: 'upcoming' })
  // The + menu, grouped so it stays short: post / plan / note / decide / chip in / surprise.
  const fabBtn = fab('New post, plan or note', () =>
    sheet([
      { text: 'New post', hint: 'Ideas, questions, news', onclick: onNewTopic },
      {
        text: 'Plan…',
        hint: "Let's meet, come by, find a day, special day",
        onclick: () =>
          sheet([
            { text: "Let's meet", hint: 'A day, a time, a place', onclick: onNewPlan },
            {
              text: 'Come by',
              hint: 'Happening now: anyone here is welcome',
              onclick: () => onNewPlan('comeby'),
            },
            {
              text: 'Find a day',
              hint: 'Everyone marks which days work',
              onclick: () => onNewPlan('find'),
            },
            {
              text: 'Special day',
              hint: 'Birthdays, anniversaries, holidays: every year',
              onclick: () => onNewPlan('special'),
            },
          ]),
      },
      {
        text: 'Note…',
        hint: 'Note, list, wish list, asks & offers',
        onclick: () =>
          sheet([
            {
              text: 'Note',
              hint: 'Anything to write down together',
              onclick: () => onNewList(false),
            },
            {
              text: 'List',
              hint: 'Groceries, to-dos, who brings what',
              onclick: () => onNewList(true),
            },
            {
              text: 'Wish list',
              hint: 'Things you’d love; others mark what they’re getting',
              onclick: () => onNewList('wish'),
            },
            {
              text: 'Asks & offers',
              hint: 'Borrow, lend, give away, lend a hand',
              onclick: () => onNewList('asks'),
            },
            {
              text: 'Time capsule',
              hint: 'Sealed now, opened together on a date',
              onclick: () => onNewList('capsule'),
            },
          ]),
      },
      {
        text: 'Decide…',
        hint: 'Secret-ballot poll, or a fair draw',
        onclick: () =>
          sheet([
            { text: 'Poll', hint: 'Decide together, by secret ballot', onclick: onNewPoll },
            {
              text: 'Draw',
              hint: 'Who makes supper, raffles, Secret Santa',
              onclick: () => onNewPlan('draw'),
            },
          ]),
      },
      {
        text: 'Chip in',
        hint: 'Put money toward something together',
        onclick: () => onNewPlan('chip'),
      },
      {
        text: 'Surprise for…',
        hint: 'A party or a gift, hidden from them until the day',
        onclick: () => onNewPlan('surprise'),
      },
    ]),
  )

  // Sealed circle: before sealing, the creator sees "Seal the circle"; after a member left,
  // the circle has ended and its contents are gone from this device.
  const banner = el('div', {})
  const content = el('div', {})
  // Members' moves to a new phone, held for a few days (heldmoves.js).
  const heldBox = el('div', {})
  const heldCards = new Map() // from -> card
  const refreshHeld = () => {
    const moves = getHeldMoves()
    for (const { from, name } of moves) {
      if (heldCards.has(from)) continue
      heldCards.set(
        from,
        heldMoveCard({
          where: 'group',
          getName: () => getHeldMoves().find((m) => m.from === from)?.name ?? name,
          getHeld: () => getHeldMoves().find((m) => m.from === from)?.claims ?? [],
          onSwitch: (to) => onSwitchMove?.(from, to),
        }),
      )
    }
    heldBox.replaceChildren(...[...heldCards.values()].map((c) => c.node))
    for (const c of heldCards.values()) c.refresh()
  }
  const refresh = () => {
    refreshHeld()
    const circle = getCircle()
    if (circle.endedAt) {
      banner.replaceChildren()
      content.replaceChildren(
        el(
          'div',
          { class: 'empty' },
          el('p', { class: 'empty-title', text: 'This circle has ended' }),
          el('p', {
            class: 'muted',
            text: `${circle.endedBy ?? 'Someone'} left, so the circle ended for everyone. Everything in it has been deleted from this device.`,
          }),
          el('button', {
            class: 'btn btn-quiet',
            type: 'button',
            text: 'Remove from this device',
            onclick: onRemoveEnded,
          }),
        ),
      )
      fabBtn.hidden = true
      status.textContent = 'Ended'
      return
    }
    const plans = getPlans()
    const lists = getLists()
    const polls = getPolls().filter((p) => !p.closed || Date.now() - p.closes < 7 * 86_400_000)
    const finds = getFinds().filter((f) => f.chosen === null && !f.closed)
    const chips = getChips().filter((c) => !c.closed)
    const drawList = getDraws().filter(
      (d) => d.kind === 'names' || !d.result || Date.now() - d.ts < 7 * 86_400_000,
    )
    const surprises = getSurprises()
    const pinned = getPins()
    const caps = getCapsules()
    // Tabs, like home: Posts · Plans · Notes · More. Pinned stays on top of every tab.
    const section = (label, rows) =>
      rows.length
        ? [
            el('p', { class: 'section-label', text: label }),
            el('ul', { class: 'list card' }, ...rows),
          ]
        : []
    const emptyTab = (text) => [el('div', { class: 'empty' }, el('p', { class: 'muted', text }))]
    const counts = {
      plans: plans.length + finds.length,
      notes: lists.length + caps.length,
      more: polls.length + drawList.length + chips.length + surprises.length,
    }
    const tabBar = el(
      'div',
      { class: 'chips group-tabs', role: 'tablist', 'aria-label': 'Show' },
      ...GROUP_TABS.map(([key, label]) =>
        el('button', {
          class: key === groupTab ? 'chip on' : 'chip',
          type: 'button',
          role: 'tab',
          'aria-selected': String(key === groupTab),
          text: counts[key] ? `${label} ${counts[key]}` : label,
          onclick: () => {
            groupTab = key
            refresh()
          },
        }),
      ),
    )
    const pinnedPart = section(
      '📌 Pinned',
      pinned.map((p) =>
        row({
          lead: el('span', {
            class: 'plan-icon',
            'aria-hidden': 'true',
            text: p.what === 'note' ? '📝' : '📌',
          }),
          title: p.title,
          subtitle: p.what === 'note' ? 'Note' : 'Post',
          onclick: p.open,
        }),
      ),
    )
    const byTab = {
      posts: () => [list],
      plans: () =>
        counts.plans
          ? [
              ...section(
                'Finding a day',
                finds.map((f) => findRow(f, onOpenFind)),
              ),
              ...section(
                'Upcoming',
                plans.map((p) => planRow(p, onOpenPlan)),
              ),
            ]
          : emptyTab('No plans yet. Make one with +.'),
      notes: () =>
        counts.notes
          ? [
              ...section(
                'Notes',
                lists.map((l) => listRow(l, onOpenList)),
              ),
              ...section(
                'Time capsules',
                caps.map((c) => capsuleRow(c, onOpenCapsule)),
              ),
            ]
          : emptyTab('No notes yet. Make one with +.'),
      more: () =>
        counts.more
          ? [
              ...section(
                'Polls',
                polls.map((p) => pollRow(p, onOpenPoll)),
              ),
              ...section(
                'Chipping in',
                chips.map((c) => chipRow(c, onOpenChip)),
              ),
              ...section(
                'Draws',
                drawList.map((d) => drawRow(d, onOpenDraw)),
              ),
              ...section(
                'Surprises',
                surprises.map((x) => surpriseRow(x, onOpenSurprise)),
              ),
            ]
          : emptyTab('Polls, draws, chip-ins and surprises show up here.'),
    }
    upcoming.replaceChildren(...pinnedPart, tabBar)
    content.replaceChildren(upcoming, ...byTab[groupTab]())
    fabBtn.hidden = Boolean(circle.close?.meWaiting)
    if (circle.close) {
      const { meWaiting, waiting } = circle.close
      const me = waiting.find((w) => w.me)
      const others = waiting.filter((w) => !w.me)
      banner.replaceChildren(
        ...(meWaiting
          ? [
              el('p', {
                class: 'card note',
                text: `You’ll join once everyone here has met you in person.${
                  me?.needs.length ? ` Still to pair 1:1 with: ${me.needs.join(', ')}.` : ''
                }`,
              }),
            ]
          : []),
        ...others.map((w) =>
          el('p', {
            class: 'card note',
            text: !w.opened
              ? `${w.name} is invited and hasn’t opened the invite yet.`
              : `${w.name} is waiting to join${w.needs.length ? `: still needs to pair 1:1 with ${w.needs.join(', ')}` : ''}.`,
          }),
        ),
      )
    } else
      banner.replaceChildren(
        ...(circle.type === 'sealed' && !circle.sealed
          ? [
              el(
                'div',
                { class: 'card note' },
                el('p', {
                  text: circle.isCreator
                    ? 'When everyone’s in, seal the circle. After that nobody can be added, and if anyone leaves, it ends for everyone.'
                    : 'This will become a sealed circle once its creator seals it: no one added after that, and if anyone leaves, it ends for everyone.',
                }),
                circle.isCreator
                  ? el('button', {
                      class: 'btn btn-small',
                      type: 'button',
                      text: `Seal the circle (${getMemberCount()} people)`,
                      onclick: onSeal,
                    })
                  : '',
              ),
            ]
          : []),
      )
    const kindLabel =
      circle.type === 'sealed' && circle.sealed
        ? 'Sealed circle · '
        : circle.type === 'close'
          ? 'Close circle · '
          : ''
    status.textContent = `${kindLabel}${plural(getMemberCount(), 'member')}`
    const topics = getTopics()
    list.replaceChildren(
      ...(topics.length
        ? topics.map((t) =>
            el(
              'li',
              {
                class: 'post',
                role: 'button',
                tabindex: '0',
                'aria-label': `${t.body.title}, ${plural(t.comments, 'comment')}`,
                onclick: () => onOpenTopic(t.key),
                onkeydown: (e) => (e.key === 'Enter' || e.key === ' ') && onOpenTopic(t.key),
              },
              el(
                'div',
                { class: 'post-main' },
                el('p', { class: 'post-meta', text: `${nameOf(t.userId)} · ${ago(t.ts)}` }),
                el('p', { class: 'post-title', text: `${doubted(t) ? '⚠️ ' : ''}${t.body.title}` }),
                t.body.text ? el('p', { class: 'post-snippet', text: t.body.text }) : '',
                el(
                  'div',
                  { class: 'post-foot' },
                  t.comments
                    ? el(
                        'p',
                        { class: 'post-meta' },
                        icon('comment'),
                        ` ${plural(t.comments, 'comment')}`,
                      )
                    : el('span', {}),
                  signals({
                    up: t.up,
                    down: t.down,
                    mine: myVote(t.key),
                    onVote: (v) => onVote(t.key, v),
                    small: true,
                  }),
                ),
              ),
            ),
          )
        : [
            el(
              'li',
              { class: 'empty' },
              el('p', { class: 'empty-title', text: 'Nothing here yet' }),
              el('p', { class: 'muted', text: 'Start the first post: plans, ideas, questions.' }),
            ),
          ]),
    )
  }

  root.replaceChildren(
    appBar({
      title: group.name,
      subtitle: status,
      onBack,
      lead: avatar(group.name, group.id, { group: true }),
      actions: [iconButton('info', `About ${group.name}: members, invite, leave`, onInfo)],
    }),
    page(heldBox, banner, content),
    fabBtn,
  )
  refresh()
  return refresh
}

export function renderNewTopic(root, { groupName, initial, onPost, onBack }) {
  const title = el('input', {
    id: 'topic-title',
    type: 'text',
    autocomplete: 'off',
    placeholder: 'Title',
    'aria-label': 'Title',
    class: 'title-input',
  })
  const text = el('textarea', {
    id: 'topic-text',
    rows: '8',
    placeholder: 'Details (optional)',
    'aria-label': 'Details',
    class: 'body-input',
  })
  if (initial) {
    title.value = initial.title ?? ''
    text.value = initial.text ?? ''
  }
  const error = el('p', { class: 'error', role: 'alert' })
  const postBtn = el('button', {
    class: 'btn btn-small',
    type: 'button',
    text: initial ? 'Save' : 'Post',
  })
  postBtn.addEventListener('click', async () => {
    error.textContent = ''
    postBtn.disabled = true
    try {
      await onPost(title.value, text.value)
    } catch (err) {
      error.textContent =
        {
          'Title needed': 'Give it a title.',
          'Title too long': `Titles are up to ${MAX_TITLE} characters.`,
          'Text too long': `Details are up to ${MAX_TOPIC_TEXT} characters.`,
        }[err.message] ??
        (navigator.onLine
          ? "Couldn't post that just now. Try again in a moment."
          : "You're offline. Your text is still here: post it when you're back online.")
      postBtn.disabled = false
    }
  })
  root.replaceChildren(
    appBar({
      title: initial ? 'Edit post' : 'New post',
      subtitle: groupName,
      onBack,
      actions: [postBtn],
    }),
    page(el('div', { class: 'compose-post' }, title, text, error)),
  )
  title.focus()
}

// One post: body, votes, comments, comment box. Returns refresh().
// One topic and its thread. Tap the post or a comment: Reply, React, Copy, and for your own:
// Edit, Unsend. "@" picks members to mention: they see "@" on the group next time they look.
export function renderTopic(
  root,
  {
    me,
    groupName,
    getTopic,
    getComments,
    getReactions,
    getMembers,
    myVote,
    nameOf,
    onVote,
    onComment,
    onReply,
    onEdit,
    onEditTopic,
    onUnsend,
    onReact,
    isPinned = () => false,
    onPin,
    onBack,
  },
) {
  const head = el('article', { class: 'post-full' })
  const list = el('ol', { class: 'comments' })
  const box = composerBar({
    id: 'comment',
    placeholder: 'Add a comment',
    label: 'Comment',
    onSend: () => send(),
  })
  const contextText = el('span', { class: 'compose-context-text' })
  const context = el(
    'div',
    { class: 'compose-context', hidden: '' },
    contextText,
    el('button', { class: 'link', type: 'button', text: 'Cancel', onclick: () => setMode(null) }),
  )
  box.form.prepend(context)
  // "@": pick who to mention (never guessed from text, so two Sams can't be confused).
  let mentioned = [] // [{ userId, name }]
  const at = el('button', {
    class: 'icon-btn at-btn',
    type: 'button',
    'aria-label': 'Mention someone',
    text: '@',
    onclick: () =>
      sheet(
        getMembers().map((m) => ({
          text: m.name,
          onclick: () => {
            if (!mentioned.some((x) => x.userId === m.userId)) mentioned.push(m)
            const sep = box.input.value && !box.input.value.endsWith(' ') ? ' ' : ''
            box.input.value = `${box.input.value}${sep}@${m.name} `
            box.grow()
            box.input.focus()
          },
        })),
      ),
  })
  box.form.querySelector('.composer-row').prepend(at)

  const scroller = el('div', { class: 'messages' }, head, list)
  let lastSent = 0
  let shown = ''
  let mode = null // null | { reply: item } | { edit: item }
  const clip = (t, n = 80) => (t.length > n ? `${t.slice(0, n)}…` : t)

  function setMode(next) {
    const wasEditing = Boolean(mode?.edit)
    mode = next
    context.hidden = !mode
    if (mode?.reply)
      contextText.textContent = `Replying to ${nameOf(mode.reply.userId)}: ${clip(mode.reply.text)}`
    if (mode?.edit) {
      contextText.textContent = 'Editing your comment'
      box.input.value = mode.edit.text
      box.grow()
    }
    if (!mode && wasEditing) {
      box.input.value = ''
      box.grow()
    }
    box.input.focus()
  }

  const reactRow = (reactions) =>
    reactions.length
      ? el(
          'span',
          { class: 'bubble-reacts' },
          ...reactions.map((r) =>
            el('span', {
              class: `react${r.mine ? ' mine' : ''}`,
              text: r.count > 1 ? `${r.emoji} ${r.count}` : r.emoji,
            }),
          ),
        )
      : ''

  function actions(item, { isTopic = false } = {}) {
    const mine = item.userId === me
    const myReaction = item.reactions.find((r) => r.mine)?.emoji
    sheet([
      { text: 'Reply', onclick: () => setMode({ reply: item }) },
      {
        text: 'React',
        onclick: () =>
          sheet([
            ...REACTIONS.map((emoji) => ({
              text: emoji === myReaction ? `${emoji}  (yours)` : emoji,
              onclick: () => onReact(item.key, emoji).catch(() => {}),
            })),
            ...(myReaction
              ? [
                  {
                    text: 'Remove my reaction',
                    onclick: () => onReact(item.key, '').catch(() => {}),
                  },
                ]
              : []),
          ]),
      },
      {
        text: 'Copy text',
        onclick: () => navigator.clipboard?.writeText(item.text).catch(() => {}),
      },
      ...(isTopic && onPin
        ? [
            isPinned()
              ? { text: 'Unpin', onclick: () => onPin(false).catch(() => {}) }
              : {
                  text: 'Pin to the top',
                  hint: 'For everyone in the group (3 pins at most)',
                  onclick: () => onPin(true).catch(() => {}),
                },
          ]
        : []),
      ...(mine
        ? [
            {
              text: 'Edit',
              onclick: () => (isTopic ? onEditTopic(item.topic) : setMode({ edit: item })),
            },
            {
              text: 'Unsend',
              hint: 'Removes it from everyone’s phone as it syncs',
              onclick: () =>
                sheet([
                  {
                    text: isTopic ? 'Unsend this post and its place here' : 'Unsend for everyone',
                    hint: "Can't undo what people have already seen",
                    onclick: () => onUnsend(item.key).catch(() => {}),
                  },
                ]),
            },
          ]
        : []),
    ])
  }

  const tappable = (node, open) => {
    node.setAttribute('role', 'button')
    node.setAttribute('tabindex', '0')
    node.addEventListener('click', (e) => {
      if (e.target.closest('a, button')) return
      open()
    })
    node.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault()
        open()
      }
    })
    return node
  }

  const refresh = () => {
    const topic = getTopic()
    if (!topic) {
      head.replaceChildren(el('p', { class: 'muted', text: 'This post is no longer here.' }))
      return
    }
    const reactions = getReactions()
    const topicItem = {
      key: topic.key,
      userId: topic.userId,
      text: [topic.body.title, topic.body.text].filter(Boolean).join('\n'),
      reactions: reactions.get(topic.key) ?? [],
      topic,
    }
    const comments = getComments().map((c) => ({
      ...c,
      text: c.body.text,
      reactions: reactions.get(c.key) ?? [],
    }))
    const sig = JSON.stringify([
      topic.body,
      topic.edited,
      topic.up,
      topic.down,
      myVote(),
      topicItem.reactions,
      comments.map((c) => [c.key, c.text, c.edited, c.reactions]),
    ])
    if (sig === shown) return
    shown = sig
    head.replaceChildren(
      tappable(
        el(
          'div',
          { class: 'post-tap', 'aria-label': `${topic.body.title}. Post options` },
          el('p', {
            class: 'post-meta',
            text: `${nameOf(topic.userId)} · ${ago(topic.ts)}${topic.edited ? ' · edited' : ''}`,
          }),
          el('h2', { class: 'post-title big', text: topic.body.title }),
          doubted(topic)
            ? el('p', {
                class: 'doubt-note',
                text: 'A few people aren’t sure about this. Check the replies.',
              })
            : '',
          topic.body.text ? richText('p', { class: 'post-body' }, topic.body.text) : '',
          reactRow(topicItem.reactions),
        ),
        () => actions(topicItem, { isTopic: true }),
      ),
      el(
        'div',
        { class: 'post-actions' },
        signals({
          up: topic.up,
          down: topic.down,
          mine: myVote(),
          onVote,
          // Not sure? Invite a reason (optional): disagreeing becomes a conversation.
          onDoubt: () => {
            box.input.placeholder = 'Say why? (optional)'
            box.input.focus()
          },
        }),
        el(
          'span',
          { class: 'post-meta' },
          icon('comment'),
          ` ${plural(topic.comments, 'comment')}`,
        ),
      ),
    )
    list.replaceChildren(
      ...comments.map((c) =>
        tappable(
          el(
            'li',
            { class: 'comment', 'aria-label': `${nameOf(c.userId)}: ${c.text}. Comment options` },
            avatar(nameOf(c.userId), c.userId, { small: true }),
            el(
              'div',
              { class: 'comment-main' },
              el(
                'p',
                { class: 'post-meta' },
                el('strong', { text: nameOf(c.userId) }),
                ` · ${ago(c.ts)}${c.edited ? ' · edited' : ''}`,
              ),
              c.quote
                ? el('span', {
                    class: 'bubble-quote',
                    text: c.quote.gone
                      ? "Original isn't here"
                      : `${nameOf(c.quote.userId)}: ${clip(c.quote.text)}`,
                  })
                : '',
              richText('p', { class: 'post-body' }, c.text),
              reactRow(c.reactions),
            ),
          ),
          () => actions(c),
        ),
      ),
    )
  }

  const send = async () => {
    box.note.textContent = ''
    if (Date.now() - lastSent < SEND_INTERVAL_MS) return
    const text = box.input.value
    // Only people whose "@Name" is still in the text are mentioned.
    const who = mentioned.filter((m) => text.includes(`@${m.name}`)).map((m) => m.userId)
    lastSent = Date.now()
    box.send.disabled = true
    try {
      if (mode?.edit) await onEdit(mode.edit.key, text)
      else if (mode?.reply) await onReply(mode.reply.key, text, who)
      else await onComment(text, who)
      box.input.value = ''
      box.grow()
      mentioned = []
      mode = null
      context.hidden = true
      scroller.scrollTop = scroller.scrollHeight
    } catch (err) {
      box.note.textContent = ['Comment too long', 'Message too long'].includes(err.message)
        ? `Max ${MAX_COMMENT} characters.`
        : ['Empty comment', 'Empty message'].includes(err.message)
          ? ''
          : navigator.onLine
            ? "Couldn't post that just now. Try again in a moment."
            : "You're offline. Try again when you're back online."
    } finally {
      box.send.disabled = false
    }
  }

  root.replaceChildren(
    el(
      'div',
      { class: 'chat-screen' },
      appBar({ title: 'Post', subtitle: groupName, onBack }),
      scroller,
      box.form,
    ),
  )
  refresh()
  return refresh
}

// Members (with words), invite in person, leave. No online dots: presence is private.
export function renderGroupInfo(
  root,
  {
    group,
    members,
    note = '',
    sealed = false,
    close = false,
    onVault = () => {},
    friends = [],
    onInvite,
    onAddFriend,
    onLeave,
    onBack,
  },
) {
  // Bring in friends you've met in person (your contacts) — a vouch, no new ceremony.
  const addFriends = () =>
    sheet(
      friends.length
        ? friends.map((f) => ({
            text: f.name,
            hint: 'Send an invite over your private 1:1 connection',
            onclick: () => onAddFriend(f.userId),
          }))
        : [{ text: 'All your friends are already here', onclick: () => {} }],
    )
  let armed = false
  const leaveBtn = el('button', {
    class: 'row-button danger',
    type: 'button',
    text: sealed ? 'Leave and end this circle' : 'Leave group',
  })
  leaveBtn.addEventListener('click', () => {
    if (armed) return onLeave()
    armed = true
    leaveBtn.textContent = sealed
      ? 'Tap again: the circle ends for everyone and is deleted'
      : 'Tap again to leave and delete it from this device'
  })
  root.replaceChildren(
    appBar({ title: group.name, subtitle: plural(members.length, 'member'), onBack }),
    page(
      el(
        'div',
        { class: 'hero' },
        avatar(group.name, group.id, { group: true }),
        el('p', { class: 'hero-title', text: group.name }),
      ),
      el('p', { class: 'section-label', text: 'Members' }),
      el(
        'ul',
        { class: 'list card' },
        ...members.map((m) =>
          row({
            lead: avatar(m.name, m.userId ?? m.name),
            title: m.isMe ? `${m.name} (you)` : m.name,
            subtitle: m.words,
          }),
        ),
      ),
      el('p', {
        class: 'section-note',
        text: sealed
          ? 'Sealed: just these people, forever. Nobody can be added, and if anyone leaves, the circle ends for everyone.'
          : close
            ? 'Close circle: everyone has met everyone in person. A friend you add joins once they’ve paired 1:1 with every member.'
            : 'Words let you check it’s really them. You can add friends you’ve met in person; anyone new joins by scanning your code, together.',
      }),
      note ? el('p', { class: 'card note', role: 'status', text: note }) : '',
      el(
        'div',
        { class: 'card' },
        sealed
          ? ''
          : el('button', {
              class: 'row-button',
              type: 'button',
              text: 'Add friends you’ve met',
              onclick: addFriends,
            }),
        sealed || close
          ? ''
          : el('button', {
              class: 'row-button',
              type: 'button',
              text: 'Meet someone new: show a code',
              onclick: onInvite,
            }),
        el('button', { class: 'row-button', type: 'button', text: '🔒 Vault', onclick: onVault }),
        leaveBtn,
      ),
    ),
  )
}
