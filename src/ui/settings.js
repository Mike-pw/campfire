import { RETENTION_DAYS } from '../config.js'
import { el } from './dom.js'

const dayLabel = (d) => (d === 1 ? '1 day' : `${d} days`)

// Settings: your name and words, how long messages stay on this device, blocked people,
// connection details, version.
// `blocked` is [{ userId, words }]: we keep no names for people you removed.
export function renderSettings(
  root,
  {
    name,
    words,
    blocked,
    version,
    retentionDays,
    canStore,
    onChangeName,
    onRetention,
    onForgetAll,
    onUnblock,
    onNet,
    onBack,
  },
) {
  const select = el(
    'select',
    { id: 'retention' },
    ...RETENTION_DAYS.map((d) => el('option', { value: String(d), text: dayLabel(d) })),
  )
  select.value = String(retentionDays)
  select.addEventListener('change', () => onRetention(Number(select.value)))

  // Two taps, like Remove: no browser confirm() dialogs.
  let armed = false
  const forgetBtn = el('button', {
    class: 'btn btn-quiet danger',
    type: 'button',
    text: 'Forget all messages',
  })
  const forgetNote = el('p', { class: 'muted small', role: 'status' })
  forgetBtn.addEventListener('click', async () => {
    if (!armed) {
      armed = true
      forgetBtn.textContent = 'Tap again to forget everything on this device'
      return
    }
    forgetBtn.disabled = true
    await onForgetAll()
    forgetBtn.textContent = 'Forget all messages'
    forgetBtn.disabled = false
    armed = false
    forgetNote.textContent = 'Done. Nothing is left on this device.'
  })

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
    el(
      'section',
      { class: 'stack' },
      el('h3', { text: 'Messages' }),
      el('label', { for: 'retention', text: 'Keep messages on this device for' }),
      select,
      el('p', {
        class: 'muted small',
        text: canStore
          ? 'Messages are kept only on your device and your friends’ devices, encrypted. Never on a server. Older ones are deleted automatically.'
          : 'This browser can’t store messages, so they disappear when you close Campfire.',
      }),
      forgetBtn,
      forgetNote,
      el('p', {
        class: 'muted small',
        text: 'Your friends keep their own copies until their own setting deletes them.',
      }),
    ),
    el('h3', { text: 'Blocked' }),
    blockedList,
    el('button', { class: 'link', type: 'button', text: 'Connection details', onclick: onNet }),
    el('p', { class: 'muted small', text: `Campfire ${version}` }),
  )
}
