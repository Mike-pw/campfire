// In-app QR scanner (spec v4 D5): open Campfire → Scan → done. The camera turns on only on
// this screen and off as soon as you leave it or a code is found. Frames never leave the
// device: they're read on the spot and thrown away.
import jsQR from 'jsqr'
import { isRealApp } from '../config.js'
import { parsePairCode } from '../pairing.js'
import { appBar, el, page } from './dom.js'

const EVERY_MS = 200
const MAX_WIDTH = 640

export function renderScan(root, { onCode, onBack }) {
  const video = el('video', { class: 'scan-video', playsinline: '', muted: '', autoplay: '' })
  video.muted = true
  const status = el('p', { class: 'muted', role: 'status', text: 'Starting the camera…' })
  const canvas = document.createElement('canvas')
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  const detector =
    'BarcodeDetector' in globalThis
      ? new globalThis.BarcodeDetector({ formats: ['qr_code'] })
      : null
  let stream = null
  let timer = null
  let done = false

  const stop = () => {
    done = true
    clearTimeout(timer)
    stream?.getTracks().forEach((t) => t.stop())
    stream = null
  }

  const read = async () => {
    if (video.readyState < 2) return null
    if (detector) {
      const codes = await detector.detect(video).catch(() => [])
      if (codes.length) return codes[0].rawValue
    }
    const scale = Math.min(1, MAX_WIDTH / video.videoWidth)
    canvas.width = Math.round(video.videoWidth * scale)
    canvas.height = Math.round(video.videoHeight * scale)
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height)
    const image = ctx.getImageData(0, 0, canvas.width, canvas.height)
    return jsQR(image.data, image.width, image.height, { inversionAttempts: 'dontInvert' })?.data
  }

  const loop = async () => {
    if (done) return
    const text = await read().catch(() => null)
    if (text) {
      try {
        const code = parsePairCode(text)
        stop()
        return onCode(code)
      } catch {
        status.textContent =
          "That's not a Campfire code. Point at the code on your friend's screen."
      }
    }
    timer = setTimeout(loop, EVERY_MS)
  }

  const start = async () => {
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
        audio: false,
      })
      if (done) return stop()
      video.srcObject = stream
      await video.play().catch(() => {})
      status.textContent = "Point at the code on your friend's screen."
      loop()
    } catch {
      status.textContent =
        "Campfire can't use the camera. Allow camera access for Campfire in your phone's settings, then try again."
    }
  }

  // Test builds only (previews/localhost): paste a link instead of scanning.
  const paste = isRealApp() ? '' : pasteBox(onCode)

  root.replaceChildren(
    appBar({ title: 'Scan a code', onBack: () => (stop(), onBack()) }),
    page(
      el(
        'div',
        { class: 'flow' },
        el('div', { class: 'scan-frame' }, video),
        status,
        el('p', {
          class: 'muted small',
          text: 'Only works with your friend right here: the code changes every few seconds.',
        }),
        paste,
      ),
    ),
  )
  start()
  return stop
}

function pasteBox(onCode) {
  const input = el('textarea', { rows: '2', autocomplete: 'off', spellcheck: 'false' })
  const error = el('p', { class: 'error', role: 'alert' })
  const form = el(
    'form',
    { class: 'stack' },
    el('label', { text: 'Test builds only: paste a link' }),
    input,
    error,
    el('button', { class: 'btn btn-quiet', type: 'submit', text: 'Use link' }),
  )
  form.addEventListener('submit', (event) => {
    event.preventDefault()
    try {
      onCode(parsePairCode(input.value))
    } catch {
      error.textContent = "That doesn't look like a Campfire code." // never echo what was pasted
    }
  })
  return form
}
