// "Where?": after choosing what to make from home (+ on Plans / Notes / Polls), pick where it
// lives: Personal, a group, or a chat with a friend. Only places that fit are offered.
import { appBar, avatar, el, page, row } from './dom.js'

// places: [{ kind: 'personal' | 'group' | 'friend', id, name, userId? }]
export function renderWhere(root, { title, me, places, onPick, onBack }) {
  const section = (label, list) =>
    list.length
      ? [
          el('p', { class: 'section-label', text: label }),
          el(
            'ul',
            { class: 'list card' },
            ...list.map((p) =>
              row({
                lead:
                  p.kind === 'personal'
                    ? avatar(me.name, me.userId)
                    : avatar(p.name, p.userId ?? p.id, { group: p.kind === 'group' }),
                title: p.name,
                subtitle:
                  p.kind === 'personal'
                    ? 'Only for you'
                    : p.kind === 'group'
                      ? 'Everyone in the group'
                      : `Just you and ${p.name}`,
                onclick: () => onPick(p),
              }),
            ),
          ),
        ]
      : []
  root.replaceChildren(
    appBar({ title, subtitle: 'Where should it go?', onBack }),
    page(
      ...section(
        'Just you',
        places.filter((p) => p.kind === 'personal'),
      ),
      ...section(
        'Groups',
        places.filter((p) => p.kind === 'group'),
      ),
      ...section(
        'Friends',
        places.filter((p) => p.kind === 'friend'),
      ),
      places.length
        ? ''
        : el(
            'div',
            { class: 'empty' },
            el('p', {
              class: 'muted',
              text: 'Nowhere yet: this needs a group. Start one with + on Chats.',
            }),
          ),
    ),
  )
}
