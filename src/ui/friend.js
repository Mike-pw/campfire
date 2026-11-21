import { MAX_NAME } from '../config.js'
import { normalizeName } from '../store.js'
import { appBar, avatar, el, page } from './dom.js'

// The ⓘ screen for one friend: verify words, rename, remove (which also blocks).
export function renderFriend(root, { friend, myWords, theirWords, onRename, onRemove, onBack }) {
  const input = el('input', {
    id: 'rename',
    type: 'text',
    autocomplete: 'off',
    maxlength: String(MAX_NAME * 2),
    'aria-label': 'Name (only you see this)',
  })
  input.value = friend.name
  const note = el('p', { class: 'error small', role: 'alert' })
  const renameForm = el(
    'form',
    { class: 'card inline-form' },
    input,
    el('button', { class: 'btn btn-small', type: 'submit', text: 'Save' }),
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
  const removeBtn = el('button', { class: 'row-button danger', type: 'button' })
  removeBtn.textContent = `Remove ${friend.name}`
  removeBtn.addEventListener('click', () => {
    if (armed) return onRemove()
    armed = true
    removeBtn.textContent = 'Tap again to remove and block'
  })

  root.replaceChildren(
    appBar({ title: 'Contact info', onBack }),
    page(
      el(
        'div',
        { class: 'hero' },
        avatar(friend.name, friend.userId),
        el('p', { class: 'hero-title', text: friend.name }),
      ),
      el('p', { class: 'section-label', text: 'Verify' }),
      el(
        'div',
        { class: 'card verify' },
        el('p', { class: 'muted small', text: `${friend.name}'s words` }),
        el('p', { class: 'words', text: theirWords }),
        el('p', { class: 'muted small', text: 'Your words' }),
        el('p', { class: 'words', text: myWords }),
      ),
      el('p', {
        class: 'section-note',
        text: 'Next time you meet, compare these out loud. If they match on both phones, nobody is in between.',
      }),
      el('p', { class: 'section-label', text: 'Name (only you see this)' }),
      renameForm,
      note,
      el('div', { class: 'card' }, removeBtn),
      el('p', {
        class: 'section-note',
        text: 'Removes them and your conversation from this device and blocks them. You can unblock in Settings.',
      }),
    ),
  )
}
