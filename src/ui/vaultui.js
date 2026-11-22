// The campfire vault screen: create it, open it together, read and add notes, lock it.
// `getState()` returns one of:
//   { kind: 'none', canCreate, missing: [names], memberCount }
//   { kind: 'notHolder', holderCount }
//   { kind: 'locked', holders: [names] }
//   { kind: 'opening', img, waitingFor: [names] }
//   { kind: 'open', notes: [{ who, when, text }] }
//   { kind: 'message', text }
import { MAX_NOTE } from '../safe.js'
import { appBar, el, page, richText } from './dom.js'

export function renderVault(
  root,
  { groupName, getState, onCreate, onOpenTogether, onHelpOpen, onAddNote, onLock, onBack },
) {
  const body = el('div', { class: 'flow' })
  const note = el('p', { class: 'error', role: 'alert' })
  let shown = ''

  const explain = (text) => el('p', { class: 'muted', text })
  const btn = (text, onclick, quiet = false) =>
    el('button', { class: quiet ? 'btn btn-quiet' : 'btn', type: 'button', text, onclick })

  const refresh = () => {
    const state = getState()
    const sig = JSON.stringify({ ...state, img: undefined })
    if (sig === shown) return
    shown = sig
    note.textContent = ''
    const lock = el('div', { class: 'vault-lock', 'aria-hidden': 'true', text: '🔒' })
    if (state.kind === 'none') {
      body.replaceChildren(
        lock,
        el('p', { class: 'empty-title', text: 'A vault for this group' }),
        explain(
          'A safe only all of you together can open. Its key is split into one piece per member; nobody can open it alone — not even the person who made it.',
        ),
        state.canCreate
          ? btn(`Create the vault (${state.memberCount} key holders)`, onCreate)
          : explain(
              `Everyone needs to be online to create it. Waiting for: ${state.missing.join(', ')}.`,
            ),
        note,
      )
    } else if (state.kind === 'notHolder') {
      body.replaceChildren(
        lock,
        explain(
          `This vault belongs to the ${state.holderCount} people who were members when it was made. You don’t hold a piece of its key.`,
        ),
      )
    } else if (state.kind === 'locked') {
      body.replaceChildren(
        lock,
        el('p', { class: 'empty-title', text: 'Locked' }),
        explain(
          `Opens only when all key holders are together: ${state.holders.join(', ')}. One of you shows a code; everyone else scans it.`,
        ),
        btn('Open together: show a code', onOpenTogether),
        btn('Help open: scan the code', onHelpOpen, true),
        note,
      )
    } else if (state.kind === 'opening') {
      body.replaceChildren(
        state.img,
        el('p', { text: 'Everyone else with a key piece: Vault → Help open → scan this.' }),
        explain(
          state.waitingFor.length
            ? `Waiting for: ${state.waitingFor.join(', ')}`
            : 'All pieces are in…',
        ),
        btn('Cancel', onLock, true),
      )
    } else if (state.kind === 'open') {
      const input = el('textarea', {
        id: 'vault-note',
        rows: '3',
        placeholder: 'Add a note to the vault',
        'aria-label': 'Note',
      })
      const add = btn('Add note', async () => {
        note.textContent = ''
        try {
          await onAddNote(input.value)
          input.value = ''
        } catch (err) {
          note.textContent =
            err.message === 'Note too long'
              ? `Notes are up to ${MAX_NOTE} characters.`
              : err.message === 'Empty note'
                ? ''
                : 'Couldn’t add that note. Try again.'
        }
      })
      body.replaceChildren(
        el('p', { class: 'empty-title', text: '🔓 Open' }),
        explain('It locks again as soon as you leave this screen.'),
        state.notes.length
          ? el(
              'ul',
              { class: 'list card' },
              ...state.notes.map((n) =>
                el(
                  'li',
                  { class: 'vault-note' },
                  el('p', { class: 'post-meta', text: `${n.who} · ${n.when}` }),
                  richText('p', { class: 'post-body' }, n.text),
                ),
              ),
            )
          : explain('Nothing in here yet.'),
        input,
        add,
        note,
        btn('Lock', onLock, true),
      )
    } else {
      body.replaceChildren(lock, explain(state.text), btn('Back', onBack, true))
    }
  }

  root.replaceChildren(appBar({ title: 'Vault', subtitle: groupName, onBack }), page(body))
  refresh()
  return refresh
}
