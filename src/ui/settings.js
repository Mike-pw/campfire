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
    recovery = null, // { met, k, needMore, holders, holding, chosen, picked, names } or null
    onChooseRecovery,
    relay, // carry for anyone (D11)
    background, // Android app: also while closed
    onRelay,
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

  const privateBox = el('input', {
    id: 'private-net',
    type: 'checkbox',
    class: 'switch',
    role: 'switch',
  })
  privateBox.checked = privateNet
  privateBox.addEventListener('change', () => onPrivateNet(privateBox.checked))

  const relayBox = el('input', { id: 'relay', type: 'checkbox', class: 'switch', role: 'switch' })
  relayBox.checked = relay
  relayBox.addEventListener('change', () => onRelay(relayBox.checked))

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
      ...(recovery ? recoverySection(recovery, onChooseRecovery) : []),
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
      el('p', { class: 'section-label', text: 'The network' }),
      el(
        'div',
        { class: 'card' },
        el(
          'label',
          { class: 'row', for: 'relay' },
          el('span', { class: 'row-main row-title', text: 'Keep the fire going' }),
          relayBox,
        ),
      ),
      el('p', {
        class: 'section-note',
        text: `Pass sealed messages along for anyone on the network, including people you don’t know${background ? ', even after you swipe Campfire away' : ', while Campfire is open'}. You can’t read theirs, and they can’t read yours. Uses some battery and data. Off: only your own messages.`,
      }),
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
// You can pick who (like a recovery contact), or leave it to everyone you've met in person.
function recoverySection(
  { met, k, needMore, holders, holding, chosen, picked, names = [], waitingToForget = 0 },
  onChoose,
) {
  const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`
  const count = chosen ? picked : met
  const who = chosen ? 'people you chose' : 'friends'
  const title = k
    ? k === count
      ? `Your ${count} ${who} together can restore you`
      : `Any ${k} of the ${count} ${who} can restore you`
    : chosen
      ? 'Choose at least 2 people'
      : `Meet ${plural(needMore, 'more friend', 'more friends')} in person`
  const sub = k
    ? chosen
      ? `${names.join(', ')}. ${holders} of ${count} have your newest piece so far`
      : `${plural(holders, 'friend has', 'friends have')} your newest piece so far`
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
      met >= 2 && onChoose
        ? row({
            title: chosen ? 'Change who can restore you' : 'Choose who can restore you',
            subtitle: chosen
              ? 'Or go back to everyone you met in person'
              : 'Pick the people you trust most, like family or a best friend',
            onclick: onChoose,
          })
        : '',
    ),
    el('p', {
      class: 'section-note',
      text: `Lose your phone? Meet enough of these people in person with a new one and your friends and groups come back (not your messages: those stay on devices). Each keeps a sealed piece, refreshed when they're around; none can open it alone.${waitingToForget ? ` Asking ${plural(waitingToForget, 'friend', 'friends')} you didn't pick to delete their old piece (next time they're around).` : ''}${holding ? ` You keep pieces for ${plural(holding, 'friend', 'friends')}.` : ''}`,
    }),
  ]
}

// Pick your recovery people: 2 to 7 friends you met in person.
export function renderChooseRecovery(root, { friends, chosen, max, onSave, onBack }) {
  const picked = new Set(chosen ?? [])
  const note = el('p', { class: 'section-note', role: 'status' })
  const save = el('button', { class: 'btn', type: 'button', text: 'Save' })
  const update = () => {
    const n = picked.size
    const k = n < 2 ? null : n <= 3 ? 2 : 3
    save.disabled = n < 2 || n > max
    note.textContent =
      n < 2
        ? 'Pick at least 2.'
        : n > max
          ? `Pick at most ${max}.`
          : `Any ${k} of these ${n} can restore you together. None of them can alone.`
  }
  const list = el(
    'ul',
    { class: 'list card' },
    ...friends.map((f) => {
      const box = el('input', { type: 'checkbox', id: `rc-${f.userId}` })
      box.checked = picked.has(f.userId)
      box.addEventListener('change', () => {
        if (box.checked) picked.add(f.userId)
        else picked.delete(f.userId)
        update()
      })
      return el(
        'li',
        { class: 'row' },
        box,
        el('label', { for: `rc-${f.userId}`, class: 'row-main row-title', text: f.name }),
      )
    }),
  )
  save.addEventListener('click', () => onSave([...picked]))
  root.replaceChildren(
    appBar({ title: 'Who can restore you', onBack }),
    page(
      el('p', {
        class: 'section-note',
        text: 'Choose people you trust with this, like family or your closest friends: together they could bring your Campfire back on a new phone. Only friends you met in person can be picked. Anyone you don’t pick is asked to delete the piece they keep for you.',
      }),
      list,
      note,
      el(
        'div',
        { class: 'stack padded' },
        save,
        chosen
          ? el('button', {
              class: 'link',
              type: 'button',
              text: 'Go back to everyone I met in person',
              onclick: () => onSave(null),
            })
          : '',
      ),
    ),
  )
  update()
}
