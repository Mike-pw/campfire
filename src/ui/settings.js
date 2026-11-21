import { RETENTION_DAYS } from '../config.js'
import { appBar, avatar, el, page, row } from './dom.js'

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
    carry,
    onCarry,
    notify,
    onNotify,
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
    { id: 'retention', class: 'row-select' },
    ...RETENTION_DAYS.map((d) => el('option', { value: String(d), text: dayLabel(d) })),
  )
  select.value = String(retentionDays)
  select.addEventListener('change', () => onRetention(Number(select.value)))

  const carryBox = el('input', { id: 'carry', type: 'checkbox', class: 'switch', role: 'switch' })
  carryBox.checked = carry
  carryBox.addEventListener('change', () => onCarry(carryBox.checked))

  // Android app only (null elsewhere): message notifications on/off.
  const notifyBox = el('input', { id: 'notify', type: 'checkbox', class: 'switch', role: 'switch' })
  notifyBox.checked = Boolean(notify)
  notifyBox.addEventListener('change', () => onNotify(notifyBox.checked))
  const notifyRow =
    notify === null
      ? ''
      : el(
          'label',
          { class: 'row', for: 'notify' },
          el('span', { class: 'row-main row-title', text: 'Message notifications' }),
          notifyBox,
        )

  // Two taps, like Remove: no browser confirm() dialogs.
  let armed = false
  const forgetBtn = el('button', {
    class: 'row-button danger',
    type: 'button',
    text: 'Forget all messages',
  })
  const forgetNote = el('p', { class: 'section-note', role: 'status' })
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
        { class: 'list card' },
        ...blocked.map((b) =>
          el(
            'li',
            { class: 'row' },
            el('div', { class: 'row-main' }, el('p', { class: 'row-title mono', text: b.words })),
            el('button', {
              class: 'link',
              type: 'button',
              text: 'Unblock',
              onclick: () => onUnblock(b.userId),
            }),
          ),
        ),
      )
    : el('div', { class: 'card' }, el('p', { class: 'row-empty', text: 'Nobody' }))

  root.replaceChildren(
    appBar({ title: 'Settings', onBack }),
    page(
      el(
        'ul',
        { class: 'list card' },
        row({
          lead: avatar(name, name),
          title: name,
          subtitle: 'Tap to change your name',
          onclick: onChangeName,
        }),
      ),
      el('p', { class: 'section-label', text: 'Your words' }),
      el('div', { class: 'card verify' }, el('p', { class: 'words', text: words })),
      el('p', {
        class: 'section-note',
        text: 'Friends see these words for you. Compare them out loud when you pair.',
      }),
      el('p', { class: 'section-label', text: 'Messages' }),
      el(
        'div',
        { class: 'card' },
        el(
          'label',
          { class: 'row', for: 'retention' },
          el('span', { class: 'row-main row-title', text: 'Keep messages for' }),
          select,
        ),
        notifyRow,
        forgetBtn,
      ),
      forgetNote,
      el('p', {
        class: 'section-note',
        text: canStore
          ? 'Messages are kept only on your device and your friends’ devices, encrypted. Never on a server. Your friends keep their own copies until their own setting deletes them.'
          : 'This browser can’t store messages, so they disappear when you close Campfire.',
      }),
      el('p', { class: 'section-label', text: 'Friends network' }),
      el(
        'div',
        { class: 'card' },
        el(
          'label',
          { class: 'row', for: 'carry' },
          el('span', { class: 'row-main row-title', text: 'Carry for friends' }),
          carryBox,
        ),
      ),
      el('p', {
        class: 'section-note',
        text: 'While Campfire is open, pass group posts on to members who were away. You can’t read anything you aren’t already a member of, and nothing can be altered on the way.',
      }),
      el('p', { class: 'section-label', text: 'Blocked' }),
      blockedList,
      el('p', { class: 'section-label', text: 'About' }),
      el(
        'ul',
        { class: 'list card' },
        row({
          title: 'Connection details',
          subtitle: 'Relays, TURN, direct or relayed',
          onclick: onNet,
        }),
        row({ title: 'Version', meta: version }),
      ),
    ),
  )
}
