import { MAX_NAME } from '../config.js'
import { normalizeName, setName } from '../store.js'
import { appBar, bottomBar, el, page } from './dom.js'
import { howItWorks } from './how.js'

// First run (and "Change name"): ask for a display name.
export function renderWelcome(root, { initialName = '', onDone, onRestore }) {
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
    { class: 'stack padded', novalidate: '' },
    el('label', { for: 'name', text: 'What should friends call you?' }),
    input,
    error,
    bottomBar(el('button', { class: 'btn', type: 'submit', text: 'Continue' })),
    // Moving from another phone you still have (docs/MOVING_PHONES.md).
    onRestore && !initialName
      ? el('button', {
          class: 'link',
          type: 'button',
          text: 'Moving from another phone?',
          onclick: onRestore,
        })
      : '',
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
    appBar({
      title: 'Campfire',
      lead: el('img', { class: 'brand', src: '/logo.svg', alt: '', width: '28', height: '28' }),
    }),
    page(
      el(
        'div',
        { class: 'empty' },
        el('img', { class: 'hero-logo', src: '/logo.svg', alt: '', width: '72', height: '72' }),
        el('p', { class: 'empty-title', text: initialName ? 'Your name' : 'Welcome to Campfire' }),
        initialName ? '' : howItWorks(),
      ),
      form,
    ),
  )
  input.focus()
}
