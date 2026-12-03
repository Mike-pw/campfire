import { appBar, el, page } from './dom.js'

// Shown once, before this phone carries anything for anyone (CAMPFIRE_V1.md D11).
export function renderHelping(root, { flame, onAgree }) {
  const box = el('input', { id: 'flame-agree', type: 'checkbox', class: 'switch', role: 'switch' })
  root.replaceChildren(
    appBar({ title: 'Everyone carries for everyone' }),
    page(
      el('p', {
        class: 'section-note',
        text: 'Campfire’s messages are carried by the people using it. When a friend is away, other people’s phones hold your message until it can reach them.',
      }),
      el('p', {
        class: 'section-note',
        text: 'While Campfire is open, this phone stores and passes on sealed messages for anyone on the network, including people you don’t know. You can’t read theirs, and they can’t read yours. It uses some battery, storage and data.',
      }),
      ...(flame
        ? [
            el(
              'div',
              { class: 'card' },
              el(
                'label',
                { class: 'row', for: 'flame-agree' },
                el('span', {
                  class: 'row-main row-title',
                  text: 'Keep the fire going',
                }),
                box,
              ),
            ),
            el('p', {
              class: 'section-note',
              text: 'Optional: do the same after you swipe Campfire away. You can turn it off any time in Settings.',
            }),
          ]
        : []),
      el(
        'div',
        { class: 'stack' },
        el('button', {
          class: 'btn',
          type: 'button',
          text: 'I’ll help carry',
          onclick: () => onAgree(box.checked),
        }),
      ),
    ),
  )
}
