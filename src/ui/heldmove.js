import { el } from './dom.js'

// "Sam says they moved to a new phone": a move held for a few days (heldmoves.js), or switched
// at once when you compare the new phone's words in person. Used in 1:1 chats and groups.
// getHeld() -> [{ to, words, until }] (until: null when two phones claim the same person).
// Returns { node, refresh }.
export function heldMoveCard({ getName, getHeld, onSwitch, where = 'chat' }) {
  const node = el('div', { class: 'card invite', hidden: '' })
  let sig = ''
  const refresh = () => {
    const claims = getHeld()
    const name = getName(claims)
    const next = JSON.stringify([name, claims])
    if (next === sig) return
    sig = next
    node.hidden = !claims.length
    if (!claims.length) return node.replaceChildren()
    const day = (ts) => new Date(ts).toLocaleDateString(undefined, { weekday: 'long' })
    const one = claims.length === 1
    const stays =
      where === 'group'
        ? `this group keeps counting their old phone until ${one ? day(claims[0].until) : 'you compare words in person'}`
        : `messages keep going to their old phone until ${one ? day(claims[0].until) : 'you compare words in person'}`
    node.replaceChildren(
      el(
        'p',
        {},
        el('strong', {
          text: one
            ? `${name} says they moved to a new phone`
            : `${claims.length} new phones say they’re ${name}`,
        }),
      ),
      el('p', {
        class: 'muted small',
        text: one
          ? `In case it wasn’t them, ${stays}. Together now? Compare words to switch right away.`
          : `Only one can be them, so ${stays}.`,
      }),
      ...claims.map((c) =>
        el(
          'div',
          { class: 'held-claim' },
          el(
            'p',
            { class: 'small' },
            'New phone’s words: ',
            el('strong', { text: c.words || '…' }),
          ),
          el('button', {
            class: 'btn btn-small',
            type: 'button',
            text: 'Their phone shows these: switch now',
            onclick: () => onSwitch?.(c.to),
          }),
        ),
      ),
    )
  }
  return { node, refresh }
}
