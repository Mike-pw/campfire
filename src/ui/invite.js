import { isAndroidApp, nfcStatus } from '../native.js'
import { el } from './dom.js'

// QR is the main way to connect, on every platform (spec v4 D5). In the Android app with NFC
// on, a quiet extra line mentions that tapping phones works too (the NFC card always carries
// the same live code).
export function inviteMethods({ img, qrText }) {
  const extra = el('p', { class: 'muted small' })
  if (isAndroidApp()) {
    nfcStatus().then(({ available, enabled }) => {
      if (available && enabled) {
        extra.textContent = 'Both on Android? You can also hold your phones back to back.'
      }
    })
  }
  return el('div', { class: 'stack' }, img, el('p', { text: qrText }), extra)
}
