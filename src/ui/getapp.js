// The doorway on phones (spec v4 D5): the website doesn't run Campfire in a phone browser; it
// gets you the one real app for your phone. A scanned friend code is never kept here: after
// installing, you open Campfire and scan again (the code stays valid for 10 minutes).
import { appBar, el, page } from './dom.js'
import { howItWorks } from './how.js'

const brand = () =>
  el('img', { class: 'brand', src: '/logo.svg', alt: '', width: '28', height: '28' })
const steps = (...items) => el('ol', { class: 'steps' }, ...items.map((t) => el('li', { text: t })))

export function renderGetApp(root, { kind, scanned, usedBrowserBefore }) {
  const android = kind === 'android-browser'
  const friendNote = scanned
    ? el('p', {
        class: 'card note',
        text: "You scanned a friend's Campfire code. Get the app first, then open it, tap Scan, and scan their code again — it stays open for 10 minutes.",
      })
    : ''
  const before = usedBrowserBefore
    ? el('p', {
        class: 'muted small',
        text: 'You used Campfire in this browser before. The app starts fresh: pair again with your friends in person.',
      })
    : ''
  const body = android
    ? [
        el('p', { class: 'empty-title', text: 'Get Campfire for Android' }),
        el('a', {
          class: 'btn',
          href: '/campfire.apk',
          download: 'Campfire.apk',
          text: 'Download Campfire',
        }),
        steps(
          'Tap Download, then open the file when it finishes.',
          'Android asks to allow installs from your browser: tap Settings, switch it on, go back, tap Install.',
          'Open Campfire, choose a name, and tap Scan to connect with your friend.',
        ),
        el('p', {
          class: 'muted small',
          text: "Campfire isn't in the Play Store on purpose: no accounts, no tracking, no company in the middle. Android shows the same warning for every app from outside the store.",
        }),
      ]
    : [
        el('p', { class: 'empty-title', text: 'Add Campfire to your Home Screen' }),
        steps(
          'Tap the Share button (the square with an arrow) at the bottom of Safari.',
          'Choose "Add to Home Screen", then tap Add.',
          'Open Campfire from your Home Screen, choose a name, and tap Scan to connect.',
        ),
        el('p', {
          class: 'muted small',
          text: 'Campfire runs from your Home Screen, not in Safari: that keeps your friends and messages in one place on your phone.',
        }),
      ]
  root.replaceChildren(
    appBar({ title: 'Campfire', lead: brand() }),
    page(
      el(
        'div',
        { class: 'empty' },
        el('img', { class: 'hero-logo', src: '/logo.svg', alt: '', width: '72', height: '72' }),
        friendNote,
        ...body,
        before,
        el('p', { class: 'section-label how-label', text: 'How Campfire works' }),
        howItWorks(),
      ),
    ),
  )
}
