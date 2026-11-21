// Group screens, forum-style: topic list (Top / New), a topic with comments and 👍/👎,
// new topic, and group info (members + words, invite in person, leave).
// All user text goes through textContent (el()).
import { MAX_COMMENT, MAX_TITLE, MAX_TOPIC_TEXT, SEND_INTERVAL_MS } from '../config.js'
import { el } from './dom.js'

const ago = (ts, now = Date.now()) => {
  const m = Math.round((now - ts) / 60000)
  if (m < 1) return 'just now'
  if (m < 60) return `${m} min ago`
  const h = Math.round(m / 60)
  if (h < 24) return `${h} h ago`
  return `${Math.round(h / 24)} d ago`
}
const back = (onBack) =>
  el('button', { class: 'link back', type: 'button', text: '← Back', onclick: onBack })

// Topic list. Returns refresh().
export function renderGroup(
  root,
  {
    group,
    getMemberCount,
    getTopics,
    getOnline,
    nameOf,
    sort,
    onSort,
    onNewTopic,
    onOpenTopic,
    onInfo,
    onBack,
  },
) {
  const status = el('p', { class: 'muted small' })
  const list = el('ol', { class: 'topics' })
  const tabs = ['top', 'new'].map((key) =>
    el('button', {
      class: key === sort ? 'tab on' : 'tab',
      type: 'button',
      'aria-pressed': String(key === sort),
      text: key === 'top' ? 'Top' : 'New',
      onclick: () => onSort(key),
    }),
  )

  const refresh = () => {
    const online = getOnline()
    status.textContent = `${getMemberCount()} members · ${online.length} here now`
    const topics = getTopics()
    list.replaceChildren(
      ...(topics.length
        ? topics.map((t) =>
            el(
              'li',
              {
                class: 'topic',
                role: 'button',
                tabindex: '0',
                onclick: () => onOpenTopic(t.key),
                onkeydown: (e) => (e.key === 'Enter' || e.key === ' ') && onOpenTopic(t.key),
              },
              el('span', {
                class: 'score',
                text: String(t.score),
                'aria-label': `score ${t.score}`,
              }),
              el(
                'div',
                { class: 'who' },
                el('p', { class: 'title', text: t.body.title }),
                el('p', {
                  class: 'muted small',
                  text: `${nameOf(t.userId)} · ${ago(t.ts)} · ${t.comments} ${t.comments === 1 ? 'comment' : 'comments'}`,
                }),
              ),
            ),
          )
        : [el('li', { class: 'muted', text: 'No topics yet. Start one!' })]),
    )
  }

  root.replaceChildren(
    back(onBack),
    el(
      'header',
      { class: 'chat-head' },
      el(
        'div',
        {},
        el(
          'p',
          { class: 'name' },
          group.name,
          el('button', {
            class: 'info',
            type: 'button',
            text: 'ⓘ',
            'aria-label': `About ${group.name}: members, invite, leave`,
            onclick: onInfo,
          }),
        ),
        status,
      ),
    ),
    el('div', { class: 'tabs', role: 'group', 'aria-label': 'Sort topics' }, ...tabs),
    list,
    el('button', { class: 'btn', type: 'button', text: 'New topic', onclick: onNewTopic }),
  )
  refresh()
  return refresh
}

export function renderNewTopic(root, { onPost, onBack }) {
  const title = el('input', { id: 'topic-title', type: 'text', autocomplete: 'off' })
  const text = el('textarea', { id: 'topic-text', rows: '5' })
  const error = el('p', { class: 'error', role: 'alert' })
  const btn = el('button', { class: 'btn', type: 'submit', text: 'Post' })
  const form = el(
    'form',
    { class: 'stack', novalidate: '' },
    el('label', { for: 'topic-title', text: `Title (up to ${MAX_TITLE} characters)` }),
    title,
    el('label', { for: 'topic-text', text: 'Details (optional)' }),
    text,
    error,
    btn,
  )
  form.addEventListener('submit', async (event) => {
    event.preventDefault()
    error.textContent = ''
    btn.disabled = true
    try {
      await onPost(title.value, text.value)
    } catch (err) {
      error.textContent =
        {
          'Title needed': 'Give it a title.',
          'Title too long': `Titles are up to ${MAX_TITLE} characters.`,
          'Text too long': `Details are up to ${MAX_TOPIC_TEXT} characters.`,
        }[err.message] ?? "Couldn't post. Try again."
      btn.disabled = false
    }
  })
  root.replaceChildren(back(onBack), el('h2', { text: 'New topic' }), form)
  title.focus()
}

// One topic: body, votes, comments, comment box. Returns refresh().
export function renderTopic(
  root,
  { getTopic, getComments, myVote, nameOf, onVote, onComment, onBack },
) {
  const head = el('div', { class: 'stack' })
  const votes = el('div', { class: 'votes' })
  const list = el('ol', { class: 'timeline' })
  const input = el('textarea', {
    id: 'comment',
    rows: '2',
    placeholder: 'Comment',
    'aria-label': 'Comment',
  })
  const note = el('span', { class: 'error small', role: 'alert' })
  const sendBtn = el('button', { class: 'btn', type: 'submit', text: 'Comment' })
  const form = el(
    'form',
    { class: 'composer' },
    input,
    el('div', { class: 'composer-row' }, note, sendBtn),
  )
  let lastSent = 0
  let shown = ''

  const voteBtn = (v, label, aria) => {
    const mine = myVote() === v
    return el('button', {
      class: mine ? 'vote on' : 'vote',
      type: 'button',
      'aria-pressed': String(mine),
      'aria-label': aria,
      text: label,
      onclick: () => onVote(mine ? 0 : v), // tap again to take your vote back
    })
  }

  const refresh = () => {
    const topic = getTopic()
    if (!topic) {
      head.replaceChildren(el('p', { class: 'muted', text: 'This topic is no longer here.' }))
      votes.replaceChildren()
      return
    }
    head.replaceChildren(
      el('h2', { class: 'title', text: topic.body.title }),
      el('p', { class: 'muted small', text: `${nameOf(topic.userId)} · ${ago(topic.ts)}` }),
      topic.body.text ? el('p', { class: 'body', text: topic.body.text }) : '',
    )
    votes.replaceChildren(
      voteBtn(1, `👍 ${topic.up}`, 'Upvote'),
      el('span', { class: 'score', text: String(topic.score) }),
      voteBtn(-1, `👎 ${topic.down}`, 'Downvote'),
    )
    const comments = getComments()
    const sig = comments.map((c) => c.id).join()
    if (sig === shown) return
    shown = sig
    list.replaceChildren(
      ...comments.map((c) =>
        el(
          'li',
          { class: 'msg' },
          el('p', { class: 'meta muted small', text: `${nameOf(c.userId)} · ${ago(c.ts)}` }),
          el('p', { class: 'body', text: c.body.text }),
        ),
      ),
    )
  }

  const send = async () => {
    note.textContent = ''
    if (Date.now() - lastSent < SEND_INTERVAL_MS) return (note.textContent = 'One a second.')
    lastSent = Date.now()
    sendBtn.disabled = true
    try {
      await onComment(input.value)
      input.value = ''
    } catch (err) {
      note.textContent =
        err.message === 'Comment too long'
          ? `Max ${MAX_COMMENT} characters.`
          : err.message === 'Empty comment'
            ? ''
            : "Couldn't post. Try again."
    } finally {
      sendBtn.disabled = false
    }
  }
  form.addEventListener('submit', (event) => {
    event.preventDefault()
    send()
  })

  root.replaceChildren(back(onBack), head, votes, el('h3', { text: 'Comments' }), list, form)
  refresh()
  return refresh
}

// Members (with words, ● if here), invite in person, leave.
export function renderGroupInfo(root, { group, members, onInvite, onLeave, onBack }) {
  let armed = false
  const leaveBtn = el('button', {
    class: 'btn btn-quiet danger',
    type: 'button',
    text: 'Leave group',
  })
  leaveBtn.addEventListener('click', () => {
    if (armed) return onLeave()
    armed = true
    leaveBtn.textContent = 'Tap again to leave and delete it from this device'
  })
  root.replaceChildren(
    back(onBack),
    el('h2', { text: group.name }),
    el(
      'ul',
      { class: 'contacts' },
      ...members.map((m) =>
        el(
          'li',
          { class: 'contact' },
          el('span', { class: m.online ? 'dot on' : 'dot', 'aria-hidden': 'true' }),
          el(
            'div',
            { class: 'who' },
            el('p', { class: 'name', text: m.isMe ? `${m.name} (you)` : m.name }),
            el('p', { class: 'muted small', text: m.words }),
          ),
        ),
      ),
    ),
    el('p', {
      class: 'small',
      text: 'New people join in person: open a new code and let them scan it.',
    }),
    el('button', { class: 'btn', type: 'button', text: 'Invite in person', onclick: onInvite }),
    leaveBtn,
  )
}
