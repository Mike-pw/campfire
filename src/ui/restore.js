// Moving to a new phone (docs/MOVING_PHONES.md).
// - renderMoveHere: the new phone. Shows a living code and its words; your old phone scans it.
// - renderMoveFrom: the old phone, after scanning. Compare words, move everything, forget here.
import { appBar, el, page } from './dom.js'

// getState() → { kind: 'waiting' | 'receiving' | 'done', got }
export function renderMoveHere(root, { img, words, onCopy = null, getState, onBack }) {
  const status = el('p', { class: 'section-note', role: 'status' })
  const refresh = () => {
    const { kind, got } = getState()
    status.textContent =
      kind === 'done'
        ? 'Everything is here. Opening Campfire…'
        : kind === 'receiving'
          ? `Receiving${got ? ` your chats (${got} parts so far)` : ''}…`
          : 'Waiting for your old phone to scan…'
  }
  root.replaceChildren(
    appBar({ title: 'Move to this phone', onBack }),
    page(
      el(
        'div',
        { class: 'flow' },
        el('p', {
          class: 'muted',
          text: 'On your old phone, open Campfire, tap Scan and scan this code. Your friends, groups and chats move here, and your old phone forgets them.',
        }),
        img,
        onCopy
          ? el('button', {
              class: 'link',
              type: 'button',
              text: 'Copy link (test builds only)',
              onclick: onCopy,
            })
          : '',
        el('p', { class: 'muted small', text: 'This phone’s words' }),
        el('p', { class: 'words', text: words }),
        status,
        el('p', {
          class: 'section-note',
          text: 'Lost your old phone? Go back and start fresh instead. When you meet friends, scan each other again; their phone asks if it’s your new one.',
        }),
      ),
    ),
  )
  refresh()
  return refresh
}

// getState() → { kind: 'confirm' | 'sending' | 'moved' | 'error', text? }
export function renderMoveFrom(root, { words, getState, onMove, onBack }) {
  const body = el('div', { class: 'flow' })
  let shown = ''
  const refresh = () => {
    const state = getState()
    const sig = JSON.stringify(state)
    if (sig === shown) return
    shown = sig
    if (state.kind === 'confirm') {
      body.replaceChildren(
        el('p', { class: 'section-label', text: 'Move your Campfire to this new phone?' }),
        el('p', { class: 'muted small', text: 'The new phone’s words' }),
        el('p', { class: 'words', text: words }),
        el('p', {
          class: 'muted',
          text: 'Check the new phone shows these same words. Only move to a phone in your hand.',
        }),
        el('button', {
          class: 'btn',
          type: 'button',
          text: 'They match: move everything',
          onclick: onMove,
        }),
        el('p', {
          class: 'section-note',
          text: 'Your friends, groups and chats go to the new phone; friends switch to it when they next connect. Then this phone forgets everything.',
        }),
      )
    } else if (state.kind === 'moved') {
      body.replaceChildren(
        el('p', { class: 'empty-title', text: 'Moved' }),
        el('p', {
          class: 'muted',
          text: 'Your Campfire is on your new phone now. Clearing this phone…',
        }),
      )
    } else {
      body.replaceChildren(el('p', { class: 'muted', role: 'status', text: state.text ?? '' }))
    }
  }
  root.replaceChildren(appBar({ title: 'Move to a new phone', onBack }), page(body))
  refresh()
  return refresh
}
