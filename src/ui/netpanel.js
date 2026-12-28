import { getNetInfo, noTurn, setNoTurn, testRelays } from '../room.js'
import { loadLog, summarize } from '../uptime.js'
import { appBar, el, page } from './dom.js'

const short = (id) => (id ? `${id.slice(0, 8)}…` : '—')
const time = (ms) =>
  new Date(ms).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })

// The "proof" panel: are we really connected directly? Refreshes every 5 s while open.
// Shows codes only — never secrets, room ids or passwords.
export function renderNetPanel(root, { onBack }) {
  const body = el('div', { class: 'stack' }, el('p', { class: 'muted', text: 'Loading…' }))
  root.replaceChildren(
    appBar({ title: 'Connection details', onBack: () => (stop(), onBack()) }),
    page(body),
  )

  let probe = null // url -> result of the last "Test relays"
  const runProbe = async () => {
    probe = new Map() // every relay shows "testing…"
    draw()
    probe = new Map((await testRelays()).map((r) => [r.url, r.result]))
    draw()
  }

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
        ...info.relays.map((r) =>
          el('li', {
            text: `${r.url} — ${probe ? (probe.get(r.url) ?? 'testing…') : r.state}`,
          }),
        ),
      ),
      el('button', {
        class: 'btn btn-quiet',
        type: 'button',
        text: 'Test relays',
        onclick: runProbe,
      }),
      el('p', { text: `TURN relay fallback: ${info.turn}` }),
      el('button', {
        class: 'btn btn-quiet',
        type: 'button',
        text: noTurn() ? 'Use the relay fallback again' : 'Test: direct connections only',
        onclick: () => {
          setNoTurn(!noTurn())
          location.reload() // rooms pick it up when they're joined again
        },
      }),
      el('p', {
        class: 'muted small',
        text: 'For testing whether phones on different networks reach each other without the relay. Each friend above then shows "direct" or stays away.',
      }),
      el('h3', { text: 'Uptime (last 8 hours)' }),
      uptimeView(),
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

// How much of the time this app was actually alive (also in the background), with signaling
// up, and with someone reachable. The overnight Android test reads this.
function uptimeView() {
  const s = summarize(loadLog())
  if (!s) return el('p', { class: 'muted', text: 'Not enough data yet.' })
  return el(
    'ul',
    { class: 'plain' },
    el('li', { text: `Since ${time(s.since)} (${s.minutes} min)` }),
    el('li', { text: `App alive: ${s.alive}% (${s.background} min in the background)` }),
    el('li', { text: `Relays reachable: ${s.signaling}%` }),
    el('li', { text: `A friend reachable: ${s.reachable}%` }),
  )
}
