// Recovery screens (CAMPFIRE_V1.md 8b).
// - renderRestore: the new phone. Shows a living code; friends scan it to hand over their piece,
//   or your old phone scans it to hand over everything.
// - renderHelpRecover: the phone that scanned. "This is my new phone" or "Help a friend".
import { appBar, avatar, el, page, row, sheet } from './dom.js'

// getState() → { got, need, done, failed }
export function renderRestore(root, { img, getState, onBack }) {
  const status = el('p', { class: 'section-note', role: 'status' })
  const refresh = () => {
    const { got, need, done } = getState()
    status.textContent = done
      ? 'Opening your backup…'
      : got
        ? `${got} of ${need} pieces so far. Ask another friend to scan.`
        : 'Waiting for the first scan…'
  }
  root.replaceChildren(
    appBar({ title: 'Restore Campfire', onBack }),
    page(
      el(
        'div',
        { class: 'flow' },
        el('p', {
          class: 'muted',
          text: 'Have your old phone? Open Campfire on it and scan this code: everything moves here.',
        }),
        el('p', {
          class: 'muted',
          text: 'Lost it? Meet friends you met in person. Each opens Campfire, taps Scan and scans this code. When enough have, your friends and groups come back (your messages don’t: they only ever lived on your phone).',
        }),
        img,
        status,
        el('p', {
          class: 'section-note',
          text: 'Afterwards Campfire on this phone is still you, with a new code inside. Friends switch to this phone after 3 days, or straight away when you compare words in person. Messages they send in between arrive once they switch.',
        }),
      ),
    ),
  )
  refresh()
  return refresh
}

// friends: [{ userId, name, face }] I keep pieces for. getState() → { kind: 'choose' |
// 'sending' | 'sent' | 'moved' | 'waiting' | 'error', text? }
export function renderHelpRecover(
  root,
  { friends, canMove, getState, onMoveHere, onHelp, onForgetHere, onBack },
) {
  const body = el('div', { class: 'flow' })
  let shown = ''
  const refresh = () => {
    const state = getState()
    const sig = JSON.stringify(state)
    if (sig === shown) return
    shown = sig
    if (state.kind === 'choose') {
      body.replaceChildren(
        el('p', {
          class: 'muted',
          text: 'This is a code for restoring Campfire on a new phone. Only help someone standing in front of you.',
        }),
        ...(canMove
          ? [
              el('p', { class: 'section-label', text: 'Is it your new phone?' }),
              el('button', {
                class: 'btn',
                type: 'button',
                text: 'Move my Campfire to it',
                onclick: onMoveHere,
              }),
              el('p', {
                class: 'section-note',
                text: 'Your friends and groups go to the new phone. Friends see you moved.',
              }),
            ]
          : []),
        el('p', { class: 'section-label', text: 'Or: who is in front of you?' }),
        friends.length
          ? el(
              'ul',
              { class: 'list card' },
              ...friends.map((f) =>
                row({
                  lead: avatar(f.name, f.userId, { face: f.face }),
                  title: f.name,
                  subtitle: 'Hand over the piece you keep for them',
                  onclick: () =>
                    sheet([
                      {
                        text: `Yes, ${f.name} is here with me`,
                        hint: 'In person, not on a call or a photo',
                        onclick: () => onHelp(f.userId),
                      },
                    ]),
                }),
              ),
            )
          : el(
              'div',
              {
                class: 'card',
              },
              el('p', { class: 'row-empty', text: 'You don’t keep a piece for anyone yet.' }),
            ),
      )
    } else if (state.kind === 'moved') {
      body.replaceChildren(
        el('p', { class: 'empty-title', text: 'Moved' }),
        el('p', {
          class: 'muted',
          text: 'Your Campfire is on your new phone now. Friends switch to it within 3 days, or straight away once this phone says it was you (it asks as each friend comes online). After that, this phone can forget everything.',
        }),
        el('button', {
          class: 'btn btn-quiet',
          type: 'button',
          text: 'Forget everything on this phone',
          onclick: onForgetHere,
        }),
      )
    } else {
      body.replaceChildren(el('p', { class: 'muted', role: 'status', text: state.text ?? '' }))
    }
  }
  root.replaceChildren(appBar({ title: 'Restoring Campfire', onBack }), page(body))
  refresh()
  return refresh
}
