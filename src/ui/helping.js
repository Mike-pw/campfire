import { appBar, el, page } from './dom.js'

// Asked once, before this phone carries anything for anyone (CAMPFIRE_V1.md D11). One choice:
// it covers Campfire open and (Android) closed. Changeable in Settings.
export function renderHelping(root, { background, onChoose }) {
  const when = background
    ? 'This phone will store and pass on sealed messages for anyone on the network, including people you don’t know, and keep doing so after you swipe Campfire away.'
    : 'While Campfire is open, this device will store and pass on sealed messages for anyone on the network, including people you don’t know.'
  root.replaceChildren(
    appBar({ title: 'Keep the fire going' }),
    page(
      el('p', {
        class: 'section-note',
        text: 'Campfire’s messages are carried by the people using it. When a friend is away, other people’s phones hold your message until it can reach them.',
      }),
      el('p', {
        class: 'section-note',
        text: `${when} You can’t read theirs, and they can’t read yours. It uses some battery, storage and data.`,
      }),
      el('p', { class: 'section-note', text: 'You can change this any time in Settings.' }),
      el(
        'div',
        { class: 'empty' },
        el('button', {
          class: 'btn',
          type: 'button',
          text: 'I’ll help carry',
          onclick: () => onChoose(true),
        }),
        el('button', {
          class: 'link',
          type: 'button',
          text: 'Not now',
          onclick: () => onChoose(false),
        }),
      ),
    ),
  )
}
