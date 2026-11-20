import { fingerprint } from '../fingerprint.js'
import { loadIdentity } from '../room.js'
import { el } from './dom.js'

// M1: show who you are — name, your three words, and a short userId.
export async function renderMe(root, { name, onChangeName }) {
  root.replaceChildren(el('p', { class: 'muted', text: 'Lighting the fire…' }))

  let identity
  try {
    identity = await loadIdentity()
  } catch {
    root.replaceChildren(
      el('p', { class: 'error', text: "Couldn't load your identity. Try reopening Campfire." }),
    )
    return
  }
  const words = await fingerprint(identity.userId)

  const card = el(
    'section',
    { class: 'card stack' },
    el('p', { class: 'muted', text: 'You are' }),
    el('p', { class: 'name', text: name }),
    el('p', { class: 'words', text: words }),
    el('p', {
      class: 'muted',
      text: 'Your three words. Friends compare these with you, out loud, when you pair.',
    }),
    el('p', { class: 'mono muted', text: `id ${identity.userId.slice(0, 12)}…` }),
  )
  // If the browser won't keep our key (e.g. storage blocked), the words will change next time.
  if (identity.persistence !== 'local') {
    card.append(
      el('p', {
        class: 'error',
        text: "This browser isn't saving your identity, so your words will change next time.",
      }),
    )
  }
  card.append(
    el('button', {
      class: 'btn btn-quiet',
      type: 'button',
      text: 'Change name',
      onclick: onChangeName,
    }),
  )
  root.replaceChildren(card)
}
