import { MAX_NAME } from '../config.js'
import { normalizeName, setName } from '../store.js'
import { el } from './dom.js'

// First run (and "Change name"): ask for a display name.
export function renderWelcome(root, { initialName = '', onDone }) {
  const input = el('input', {
    id: 'name',
    type: 'text',
    autocomplete: 'off',
    enterkeyhint: 'done',
    maxlength: String(MAX_NAME * 2), // generous: real limit is code points, checked below
    required: '',
  })
  input.value = initialName
  const error = el('p', { class: 'error', role: 'alert' })
  const form = el(
    'form',
    { class: 'stack', novalidate: '' },
    el('label', { for: 'name', text: 'What should friends call you?' }),
    input,
    error,
    el('button', { class: 'btn', type: 'submit', text: 'Continue' }),
  )
  form.addEventListener('submit', (event) => {
    event.preventDefault()
    if (!normalizeName(input.value)) {
      error.textContent = `Use 1–${MAX_NAME} characters.`
      return
    }
    onDone(setName(input.value))
  })
  root.replaceChildren(
    el('p', {
      class: 'muted',
      text: "Private chat with people you've met in person. Messages go phone to phone, never through our servers.",
    }),
    form,
  )
  input.focus()
}
