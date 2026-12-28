import { el } from './dom.js'

// "How Campfire works", in three lines (welcome screen and the get-the-app pages).
export function howItWorks() {
  const item = (title, text) =>
    el(
      'li',
      {},
      el('p', { class: 'how-title', text: title }),
      el('p', { class: 'muted small', text }),
    )
  return el(
    'ul',
    { class: 'how' },
    item(
      'Meet in person',
      'You connect by scanning a code together. Nobody can add you from afar.',
    ),
    item(
      'Phone to phone',
      'Messages are end-to-end encrypted and readable only on your devices and your friends’. No accounts, no company in the middle.',
    ),
    item(
      'We are the network',
      'While Campfire is open, it passes sealed messages along for other users, and theirs carry yours. Nobody but the sender and the person it’s for can open them.',
    ),
  )
}
