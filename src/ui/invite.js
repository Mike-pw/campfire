import { isAndroidApp, nfcStatus } from '../native.js'
import { el } from './dom.js'

// Tap first, QR as the backup (spec v4 D5). In the Android app with NFC on: a big "hold your
// phones together" prompt and a small "show a QR code instead" link. Otherwise (NFC off or
// missing, web app, iPhone): the living QR straight away.
export function inviteMethods({ img, tapText, qrText }) {
  const qr = el('div', { class: 'stack' }, img, el('p', { text: qrText }))
  const hint = el('p', { class: 'muted small' })
  const showQr = () => box.replaceChildren(qr, hint)
  const tap = el(
    'div',
    { class: 'tap' },
    el('div', { class: 'tap-rings', 'aria-hidden': 'true' }, el('span'), el('span'), el('span')),
    el('p', { class: 'tap-title', text: 'Hold your phones back to back' }),
    el('p', { class: 'muted', text: tapText }),
    el('button', {
      class: 'link',
      type: 'button',
      text: 'Show a QR code instead',
      onclick: showQr,
    }),
  )
  const box = el('div', { class: 'stack' })
  if (!isAndroidApp()) {
    showQr()
    return box
  }
  box.replaceChildren(tap)
  nfcStatus().then(({ available, enabled }) => {
    if (available && enabled) return
    if (available) hint.textContent = 'Turn on NFC in Settings to pair by tapping phones.'
    showQr()
  })
  return box
}
