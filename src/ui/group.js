// Group screens, forum-style (think a small private subreddit): posts with ▲ score ▼, a
// Top / New switch, a post page with comments, a new-post page and group info.
// All user text goes through textContent (el()).
import { MAX_COMMENT, MAX_TITLE, MAX_TOPIC_TEXT, SEND_INTERVAL_MS } from '../config.js'
import { appBar, avatar, composerBar, el, fab, icon, iconButton, page, row, sheet } from './dom.js'

const ago = (ts, now = Date.now()) => {
  const m = Math.round((now - ts) / 60000)
  if (m < 1) return 'now'
  if (m < 60) return `${m}m`
  const h = Math.round(m / 60)
  if (h < 24) return `${h}h`
  return `${Math.round(h / 24)}d`
}
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`

// ▲ score ▼, tap an arrow again to take your vote back.
function voteColumn({ score, mine, onVote, horizontal = false }) {
  const arrow = (v, name, label) =>
    el(
      'button',
      {
        class: mine === v ? `vote-btn on ${name}` : `vote-btn ${name}`,
        type: 'button',
        'aria-label': label,
        'aria-pressed': String(mine === v),
        onclick: (e) => (e.stopPropagation(), onVote(mine === v ? 0 : v)),
      },
      icon(name),
    )
  return el(
    'div',
    { class: horizontal ? 'votes row-votes' : 'votes' },
    arrow(1, 'up', 'Upvote'),
    el('span', {
      class: mine ? `score voted-${mine > 0 ? 'up' : 'down'}` : 'score',
      text: String(score),
    }),
    arrow(-1, 'down', 'Downvote'),
  )
}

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
    getOnline,
    myVote,
    nameOf,
    sort,
    onSort,
    onVote,
    onNewTopic,
    onOpenTopic,
    onInfo,
    onBack,
  },
) {
  const status = el('p', {})
  const list = el('ol', { class: 'posts' })
  const fabBtn = fab('New post', onNewTopic)
  const tabs = el(
    'div',
    { class: 'segmented', role: 'group', 'aria-label': 'Sort posts' },
    ...['top', 'new'].map((key) =>
      el('button', {
        class: key === sort ? 'seg on' : 'seg',
        type: 'button',
        'aria-pressed': String(key === sort),
        text: key === 'top' ? 'Top' : 'New',
        onclick: () => onSort(key),
      }),
    ),
  )

  // Sealed circle: before sealing, the creator sees "Seal the circle"; after a member left,
  // the circle has ended and its contents are gone from this device.
  const banner = el('div', {})
  const content = el('div', {})
  const refresh = () => {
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
    content.replaceChildren(tabs, list)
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
    const here = getOnline().length
    const kindLabel =
      circle.type === 'sealed' && circle.sealed
        ? 'Sealed circle · '
        : circle.type === 'close'
          ? 'Close circle · '
          : ''
    status.textContent = `${kindLabel}${plural(getMemberCount(), 'member')}${here ? ` · ${here} here` : ''}`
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
                'aria-label': `${t.body.title}, score ${t.score}, ${plural(t.comments, 'comment')}`,
                onclick: () => onOpenTopic(t.key),
                onkeydown: (e) => (e.key === 'Enter' || e.key === ' ') && onOpenTopic(t.key),
              },
              voteColumn({ score: t.score, mine: myVote(t.key), onVote: (v) => onVote(t.key, v) }),
              el(
                'div',
                { class: 'post-main' },
                el('p', { class: 'post-meta', text: `${nameOf(t.userId)} · ${ago(t.ts)}` }),
                el('p', { class: 'post-title', text: t.body.title }),
                t.body.text ? el('p', { class: 'post-snippet', text: t.body.text }) : '',
                el(
                  'p',
                  { class: 'post-meta' },
                  icon('comment'),
                  ` ${plural(t.comments, 'comment')}`,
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
      lead: avatar(group.name, group.id, { square: true }),
      actions: [iconButton('info', `About ${group.name}: members, invite, leave`, onInfo)],
    }),
    page(banner, content),
    fabBtn,
  )
  refresh()
  return refresh
}

export function renderNewTopic(root, { groupName, onPost, onBack }) {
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
  const error = el('p', { class: 'error', role: 'alert' })
  const postBtn = el('button', { class: 'btn btn-small', type: 'button', text: 'Post' })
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
    appBar({ title: 'New post', subtitle: groupName, onBack, actions: [postBtn] }),
    page(el('div', { class: 'compose-post' }, title, text, error)),
  )
  title.focus()
}

// One post: body, votes, comments, comment box. Returns refresh().
export function renderTopic(
  root,
  { groupName, getTopic, getComments, myVote, nameOf, onVote, onComment, onBack },
) {
  const head = el('article', { class: 'post-full' })
  const list = el('ol', { class: 'comments' })
  const box = composerBar({
    id: 'comment',
    placeholder: 'Add a comment',
    label: 'Comment',
    onSend: () => send(),
  })
  const scroller = el('div', { class: 'messages' }, head, list)
  let lastSent = 0
  let shown = ''

  const refresh = () => {
    const topic = getTopic()
    if (!topic) {
      head.replaceChildren(el('p', { class: 'muted', text: 'This post is no longer here.' }))
      return
    }
    head.replaceChildren(
      el('p', { class: 'post-meta', text: `${nameOf(topic.userId)} · ${ago(topic.ts)}` }),
      el('h2', { class: 'post-title big', text: topic.body.title }),
      topic.body.text ? el('p', { class: 'post-body', text: topic.body.text }) : '',
      el(
        'div',
        { class: 'post-actions' },
        voteColumn({ score: topic.score, mine: myVote(), onVote, horizontal: true }),
        el(
          'span',
          { class: 'post-meta' },
          icon('comment'),
          ` ${plural(topic.comments, 'comment')}`,
        ),
      ),
    )
    const comments = getComments()
    const sig = comments.map((c) => c.id).join()
    if (sig === shown) return
    shown = sig
    list.replaceChildren(
      ...comments.map((c) =>
        el(
          'li',
          { class: 'comment' },
          avatar(nameOf(c.userId), c.userId, { small: true }),
          el(
            'div',
            { class: 'comment-main' },
            el(
              'p',
              { class: 'post-meta' },
              el('strong', { text: nameOf(c.userId) }),
              ` · ${ago(c.ts)}`,
            ),
            el('p', { class: 'post-body', text: c.body.text }),
          ),
        ),
      ),
    )
  }

  const send = async () => {
    box.note.textContent = ''
    if (Date.now() - lastSent < SEND_INTERVAL_MS) return
    lastSent = Date.now()
    box.send.disabled = true
    try {
      await onComment(box.input.value)
      box.input.value = ''
      box.grow()
      scroller.scrollTop = scroller.scrollHeight
    } catch (err) {
      box.note.textContent =
        err.message === 'Comment too long'
          ? `Max ${MAX_COMMENT} characters.`
          : err.message === 'Empty comment'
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

// Members (with words, dot if here), invite in person, leave.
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
        avatar(group.name, group.id, { square: true }),
        el('p', { class: 'hero-title', text: group.name }),
      ),
      el('p', { class: 'section-label', text: 'Members' }),
      el(
        'ul',
        { class: 'list card' },
        ...members.map((m) =>
          row({
            lead: avatar(m.name, m.userId ?? m.name, { online: m.online }),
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
