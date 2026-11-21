import { el } from './dom.js'

// Settings: your name and words, blocked people, connection details, version.
// `blocked` is [{ userId, words }]: we keep no names for people you removed.
export function renderSettings(
  root,
  { name, words, blocked, version, onChangeName, onUnblock, onNet, onBack },
) {
  const blockedList = blocked.length
    ? el(
        'ul',
        { class: 'plain' },
        ...blocked.map((b) =>
          el(
            'li',
            { class: 'row' },
            el('span', { class: 'mono', text: b.words }),
            el('button', {
              class: 'link',
              type: 'button',
              text: 'Unblock',
              onclick: () => onUnblock(b.userId),
            }),
          ),
        ),
      )
    : el('p', { class: 'muted small', text: 'Nobody.' })

  root.replaceChildren(
    el('button', { class: 'link back', type: 'button', text: '← Back', onclick: onBack }),
    el('h2', { text: 'Settings' }),
    el(
      'section',
      { class: 'card stack' },
      el('p', { class: 'muted small', text: 'You' }),
      el('p', { class: 'name', text: name }),
      el('button', { class: 'link', type: 'button', text: 'Change name', onclick: onChangeName }),
      el('p', { class: 'muted small', text: 'Your words' }),
      el('p', { class: 'words', text: words }),
      el('p', {
        class: 'small',
        text: 'Friends see these words for you. Compare them out loud when you pair.',
      }),
    ),
    el('h3', { text: 'Blocked' }),
    blockedList,
    el('button', { class: 'link', type: 'button', text: 'Connection details', onclick: onNet }),
    el('p', { class: 'muted small', text: `Campfire ${version}` }),
  )
}
