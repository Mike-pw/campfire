import { appBar, el, page } from './dom.js'

// Asked once, before this phone carries anything for anyone (CAMPFIRE_V1.md D11). One choice:
// it covers Campfire open and (Android) closed. Changeable in Settings.
export function renderHelping(root, { background, onChoose }) {
  const when = background ? 'even after you swipe Campfire away' : 'while Campfire is open'
  // Only what's true today: Nostr, STUN and TURN still help phones connect, so no "no third parties".
  root.replaceChildren(
    appBar({ title: 'Keep the fire going' }),
    page(
      el('div', { class: 'empty' }, el('p', { class: 'empty-title', text: 'We are the network' })),
      el('p', {
        class: 'section-note',
        text: 'Your messages stay yours. No ads, no tracking, no algorithms, and no company storing your conversations. They live on your phone and other users’ phones, end-to-end encrypted: only you and the people you’re talking to can read them.',
      }),
      el('p', {
        class: 'section-note',
        text: 'Big tech pays for its servers with your data. Here, we carry for each other instead: your phone passes along sealed messages for others, and theirs do the same for you.',
      }),
      el('p', {
        class: 'section-note',
        text: `The price is a little battery, storage and data. Your phone helps anyone on the network, including people you don’t know, ${when}. You can’t read what you carry, and nobody carrying yours can read it.`,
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
