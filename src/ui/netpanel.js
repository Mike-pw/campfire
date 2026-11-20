import { getNetInfo } from '../room.js'
import { el } from './dom.js'

const short = (id) => (id ? `${id.slice(0, 8)}…` : '—')
const time = (ms) =>
  new Date(ms).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })

// The "proof" panel: are we really connected directly? Refreshes every 5 s while open.
// Shows codes only — never secrets, room ids or passwords.
export function renderNetPanel(root, { onBack }) {
  const body = el('div', { class: 'stack' }, el('p', { class: 'muted', text: 'Loading…' }))
  root.replaceChildren(
    el('h2', { text: 'Connection details' }),
    body,
    el('button', {
      class: 'link',
      type: 'button',
      text: 'Back',
      onclick: () => (stop(), onBack()),
    }),
  )

  const draw = async () => {
    const info = await getNetInfo()
    const rows = info.channels.map((ch) => {
      const p = ch.peers[0]
      const detail = p ? `here · ${p.path} · ${p.state} · ${p.pingMs ?? '?'} ms` : 'away'
      return el('li', {}, el('strong', { text: ch.label }), ` — ${detail}`)
    })
    body.replaceChildren(
      el('p', {
        class: 'mono',
        text: `you: user ${short(info.self?.userId)} · peer ${short(info.self?.peerId)}`,
      }),
      el('h3', { text: 'Friends' }),
      rows.length
        ? el('ul', { class: 'plain' }, ...rows)
        : el('p', { class: 'muted', text: 'No friends yet.' }),
      el('p', { text: `Unexpected peers seen: ${info.unexpectedPeers}` }),
      el('h3', { text: 'Relays' }),
      el('p', {
        class: 'muted small',
        text: 'Used only while you have friends or a pairing code open.',
      }),
      el(
        'ul',
        { class: 'plain mono' },
        ...info.relays.map((r) => el('li', { text: `${r.url} — ${r.state}` })),
      ),
      el('p', { text: `TURN relay fallback: ${info.turn}` }),
      el('h3', { text: 'Recent errors' }),
      info.errors.length
        ? el(
            'ul',
            { class: 'plain mono' },
            ...info.errors.map((e) => el('li', { text: `${time(e.at)} ${e.code}` })),
          )
        : el('p', { class: 'muted', text: 'None.' }),
    )
  }
  draw()
  const timer = setInterval(draw, 5000)
  const stop = () => clearInterval(timer)
  return stop
}
