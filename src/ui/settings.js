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
    face,
    onFace,
    words,
    blocked,
    version,
    retentionDays,
    carry,
    onCarry,
    recovery = null, // { met, k, needMore, holders, holding } or null (can't store here)
    flame = null, // null = not available (not the Android app 0.7.0+)
    onFlame,
    privateNet = false, // groups only through people you've met in person (beta)
    onPrivateNet,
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

  const privateBox = el('input', {
    id: 'private-net',
    type: 'checkbox',
    class: 'switch',
    role: 'switch',
  })
  privateBox.checked = privateNet
  privateBox.addEventListener('change', () => onPrivateNet(privateBox.checked))

  const flameBox = el('input', { id: 'flame', type: 'checkbox', class: 'switch', role: 'switch' })
  flameBox.checked = Boolean(flame)
  flameBox.addEventListener('change', () => onFlame(flameBox.checked))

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
          lead: avatar(name, name, { face: face?.emoji ? face : null }),
          title: name,
          subtitle: 'Tap to change your name',
          onclick: onChangeName,
        }),
        row({
          title: 'Your face',
          subtitle: face?.emoji
            ? 'An emoji and a colour friends see'
            : 'Pick an emoji and a colour',
          onclick: onFace,
        }),
      ),
      el('p', { class: 'section-label', text: 'Your words' }),
      el('div', { class: 'card verify' }, el('p', { class: 'words', text: words })),
      el('p', {
        class: 'section-note',
        text: 'Friends see these words for you. Compare them out loud when you pair.',
      }),
      ...(recovery ? recoverySection(recovery) : []),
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
      ...(flame === null
        ? []
        : [
            el(
              'div',
              { class: 'card' },
              el(
                'label',
                { class: 'row', for: 'flame' },
                el('span', { class: 'row-main row-title', text: 'Hold the flame' }),
                flameBox,
              ),
            ),
            el('p', {
              class: 'section-note',
              text: 'Keep passing messages on for friends after you swipe Campfire away. Uses some battery. To stop it, turn this off, or stop Campfire in Android’s active apps.',
            }),
          ]),
      el(
        'div',
        { class: 'card' },
        el(
          'label',
          { class: 'row', for: 'private-net' },
          el('span', { class: 'row-main row-title', text: 'Private network (beta)' }),
          privateBox,
        ),
      ),
      el('p', {
        class: 'section-note',
        text: 'Groups travel only through people you’ve met in person, so nobody else in a group ever gets a direct line to your phone. Needs friends on this version or newer. Campfire restarts when you change it.',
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

// Social recovery: friends met in person each keep a sealed piece; enough of them restore you.
function recoverySection({ met, k, needMore, holders, holding }) {
  const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`
  const title = k
    ? k === met
      ? `Your ${met} friends together can restore you`
      : `Any ${k} of your ${met} friends can restore you`
    : `Meet ${plural(needMore, 'more friend', 'more friends')} in person`
  const sub = k
    ? `${plural(holders, 'friend has', 'friends have')} your newest piece so far`
    : 'Recovery starts once 2 friends you met in person keep a piece'
  return [
    el('p', { class: 'section-label', text: 'Recovery' }),
    el(
      'ul',
      { class: 'list card' },
      el(
        'li',
        { class: 'row' },
        el(
          'div',
          { class: 'row-main' },
          el('p', { class: 'row-title', text: title }),
          el('p', { class: 'row-sub', text: sub }),
        ),
      ),
    ),
    el('p', {
      class: 'section-note',
      text: `Lose your phone? Meet enough of these friends in person with a new one and your friends and groups come back (not your messages: those stay on devices). Each friend keeps a sealed piece, refreshed when they're around; none can open it alone.${holding ? ` You keep pieces for ${plural(holding, 'friend', 'friends')}.` : ''}`,
    }),
  ]
}
