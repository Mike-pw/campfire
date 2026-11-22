// "Your face": one emoji and a colour, shown to friends instead of your initial (CAMPFIRE_V1.md
// 5.4 `profile`). An emoji is text: tiny, private, nothing ever uploaded or downloaded.
import { PALETTE_SIZE } from '../kinds.js'
import { appBar, avatar, el, page } from './dom.js'

const CHOICES = [
  '🦊',
  '🐻',
  '🐼',
  '🦉',
  '🐢',
  '🐙',
  '🦋',
  '🐝',
  '🌲',
  '🌵',
  '🌻',
  '🍄',
  '🔥',
  '🌙',
  '⭐',
  '🌊',
  '⛰️',
  '🎸',
  '🥁',
  '🎨',
  '📚',
  '⚽',
  '🚲',
  '☕',
]

export function renderFace(root, { name, face, onSave, onClear, onBack }) {
  let emoji = face?.emoji || CHOICES[0]
  let color = face?.color ?? 0
  const preview = el('div', { class: 'face-preview' })
  const draw = () => {
    preview.replaceChildren(avatar(name, name, { face: { emoji, color } }))
    for (const b of emojiGrid.children)
      b.setAttribute('aria-pressed', String(b.dataset.v === emoji))
    for (const b of colorGrid.children)
      b.setAttribute('aria-pressed', String(b.dataset.v === String(color)))
  }
  const emojiGrid = el(
    'div',
    { class: 'face-grid', role: 'group', 'aria-label': 'Emoji' },
    ...CHOICES.map((e) =>
      el('button', {
        type: 'button',
        'data-v': e,
        text: e,
        'aria-label': e,
        onclick: () => ((emoji = e), draw()),
      }),
    ),
  )
  const colorGrid = el(
    'div',
    { class: 'face-grid face-colors', role: 'group', 'aria-label': 'Colour' },
    ...Array.from({ length: PALETTE_SIZE }, (_, i) =>
      el('button', {
        type: 'button',
        'data-v': String(i),
        'aria-label': `Colour ${i + 1}`,
        class: 'avatar',
        'data-color': String(i),
        onclick: () => ((color = i), draw()),
      }),
    ),
  )
  // Any other emoji: type or paste one.
  const own = el('input', {
    id: 'own-emoji',
    maxlength: '16',
    autocomplete: 'off',
    placeholder: 'Or type any emoji',
  })
  own.addEventListener('input', () => {
    const v = own.value.trim()
    if (v && !/\s/.test(v) && v.length <= 16) {
      emoji = v
      draw()
    }
  })

  root.replaceChildren(
    appBar({ title: 'Your face', onBack }),
    page(
      preview,
      el('p', { class: 'section-label', text: 'Emoji' }),
      emojiGrid,
      el('div', { class: 'stack' }, own),
      el('p', { class: 'section-label', text: 'Colour' }),
      colorGrid,
      el('p', { class: 'section-note', text: 'Friends see this instead of your initial.' }),
      el(
        'div',
        { class: 'stack' },
        el('button', {
          class: 'btn',
          type: 'button',
          text: 'Save',
          onclick: () => onSave({ emoji, color }),
        }),
        face?.emoji
          ? el('button', {
              class: 'btn btn-quiet',
              type: 'button',
              text: 'Use my initial',
              onclick: onClear,
            })
          : '',
      ),
    ),
  )
  draw()
}
