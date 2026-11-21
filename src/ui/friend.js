import { MAX_NAME } from '../config.js'
import { normalizeName } from '../store.js'
import { el } from './dom.js'

// The ⓘ screen for one friend: verify words, rename, remove (which also blocks).
export function renderFriend(root, { friend, myWords, theirWords, onRename, onRemove, onBack }) {
  const input = el('input', {
    id: 'rename',
    type: 'text',
    autocomplete: 'off',
    maxlength: String(MAX_NAME * 2),
  })
  input.value = friend.name
  const note = el('p', { class: 'error small', role: 'alert' })
  const renameForm = el(
    'form',
    { class: 'stack' },
    el('label', { for: 'rename', text: 'Name (only you see this)' }),
    input,
    note,
    el('button', { class: 'btn btn-quiet', type: 'submit', text: 'Save name' }),
  )
  renameForm.addEventListener('submit', (event) => {
    event.preventDefault()
    if (!normalizeName(input.value)) {
      note.textContent = `Use 1–${MAX_NAME} characters.`
      return
    }
    onRename(input.value)
  })

  // Two taps to remove: no browser confirm() dialogs.
  let armed = false
  const removeBtn = el('button', { class: 'btn btn-quiet danger', type: 'button' })
  removeBtn.textContent = `Remove ${friend.name}`
  removeBtn.addEventListener('click', () => {
    if (armed) return onRemove()
    armed = true
    removeBtn.textContent = 'Tap again to remove and block'
  })

  root.replaceChildren(
    el('button', { class: 'link back', type: 'button', text: '← Back', onclick: onBack }),
    el('h2', { text: friend.name }),
    el(
      'section',
      { class: 'card stack' },
      el('h3', { text: 'Verify' }),
      el('p', { class: 'muted small', text: `${friend.name}'s words` }),
      el('p', { class: 'words', text: theirWords }),
      el('p', { class: 'muted small', text: 'Your words' }),
      el('p', { class: 'words', text: myWords }),
      el('p', {
        class: 'small',
        text: 'Next time you meet, compare these out loud. If they match on both phones, nobody is in between.',
      }),
    ),
    renameForm,
    el(
      'section',
      { class: 'stack' },
      removeBtn,
      el('p', {
        class: 'muted small',
        text: 'Removes them and your conversation from this device and blocks them. You can unblock in Settings.',
      }),
    ),
  )
}
