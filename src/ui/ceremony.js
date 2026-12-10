// The campfire ceremony (spec v3 D4): a group forms with everyone physically together.
// Host: shows one QR for 10 minutes; each person who scans it appears in a list with their
// words; the host lets them in once their words match. Scanner: compares the host's words and
// waits to be let in. Both sides must confirm, exactly like pairing a friend.
import qrcode from 'qrcode-generator'
import { ceremonyChannel, groupKeys } from '../channels.js'
import { isRealApp, MAX_MEMBERS, MAX_NAME, PAIR_TTL_MS } from '../config.js'
import { randomBase64url } from '../crypto.js'
import { fingerprint } from '../fingerprint.js'
import { parseWelcome, welcomeFor } from '../groups.js'
import { frameCounter, isFreshFrame, joinLink, makeFrame } from '../pairing.js'
import { ensureTurn, startCeremony } from '../room.js'
import { normalizeName } from '../store.js'
import { offerOverNfc, stopOfferingOverNfc } from '../native.js'
import { inviteMethods } from './invite.js'
import { appBar, bottomBar, el, page } from './dom.js'

const SCAN_TIMEOUT_MS = 45 * 1000
const cleanName = (raw) => normalizeName(String(raw).slice(0, MAX_NAME * 2)) ?? 'Someone'

// "Start a group": just a name. The ceremony screen follows.
// "Start a group": a name, then who's joining. Friends you've already met in person get an
// invite over your 1:1 connection (a vouch); anyone new joins by scanning your code, together.
export function renderStartGroup(root, { friends = [], onCreate, onBack }) {
  const input = el('input', { id: 'group-name', type: 'text', autocomplete: 'off' })
  const error = el('p', { class: 'error', role: 'alert' })
  const picks = friends.map((f) => {
    const box = el('input', { type: 'checkbox', class: 'switch', id: `pick-${f.userId}` })
    return { f, box }
  })
  const chosen = () => picks.filter((p) => p.box.checked).map((p) => p.f.userId)
  const submit = (ceremony) => {
    const name = normalizeName(input.value)
    if (!name) return (error.textContent = `Use 1–${MAX_NAME} characters.`)
    onCreate(name, chosen(), ceremony, type.value)
  }
  const start = el('button', { class: 'btn', type: 'submit', text: 'Start group' })
  const withCode = el('button', {
    class: 'btn btn-quiet',
    type: 'button',
    text: 'Start and show a code for people here',
    onclick: () => submit(true),
  })
  // What kind: a Group (default), a Close circle or a Sealed circle.
  const TYPES = [
    ['open', 'Group', 'Members can bring in friends they’ve met in person.'],
    ['close', 'Close circle', 'Everyone must have met everyone in person (paired 1:1).'],
    [
      'sealed',
      'Sealed circle',
      'Just these people, forever. If anyone leaves, it ends for everyone.',
    ],
  ]
  const type = el(
    'select',
    { id: 'group-type', class: 'row-select' },
    ...TYPES.map(([value, label]) => el('option', { value, text: label })),
  )
  const typeHint = el('p', { class: 'muted small', text: TYPES[0][2] })
  type.addEventListener('change', () => {
    typeHint.textContent = TYPES.find(([v]) => v === type.value)[2]
    // Close circles grow only through people already paired 1:1: no code for strangers.
    withCode.hidden = type.value === 'close'
  })
  const form = el(
    'form',
    { class: 'stack', novalidate: '' },
    el('label', { for: 'group-name', text: 'Name your group' }),
    input,
    error,
    el('label', { for: 'group-type', text: 'Kind' }),
    type,
    typeHint,
  )
  form.addEventListener('submit', (event) => {
    event.preventDefault()
    // No friends yet: a group always starts with a code for the people around you.
    if (friends.length === 0 && type.value === 'close') {
      error.textContent =
        'A close circle needs friends you’ve paired with 1:1. Pair first, then start it.'
      return
    }
    submit(friends.length === 0 && type.value !== 'close')
  })
  const who = friends.length
    ? [
        el('p', { class: 'section-label', text: 'Who’s joining?' }),
        el(
          'div',
          { class: 'card' },
          ...picks.map(({ f, box }) =>
            el(
              'label',
              { class: 'row', for: box.id },
              el('span', { class: 'row-main row-title', text: f.name }),
              box,
            ),
          ),
        ),
        el('p', {
          class: 'section-note',
          text: 'Friends you’ve met in person get an invite. Anyone new joins by scanning your code, together.',
        }),
      ]
    : [
        el('p', {
          class: 'muted',
          text: 'Everyone who joins must be here with you: they scan your code and compare words with you.',
        }),
      ]
  form.append(
    ...who,
    bottomBar(
      friends.length
        ? start
        : el('button', { class: 'btn', type: 'submit', text: 'Light the campfire' }),
      friends.length ? withCode : '',
    ),
  )
  root.replaceChildren(
    appBar({ title: 'Start a group', onBack }),
    page(el('div', { class: 'flow' }, form)),
  )
  input.focus()
}

// Host side. `getGroup()` returns the latest group record; `admit(userId, name)` adds a member
// and returns the updated record. Returns a stop function.
export function renderCeremonyHost(root, { me, myName, getGroup, admit, getBkeys, onDone }) {
  const code = randomBase64url(32)
  const startedAt = Date.now()
  let link = ''
  let shownFrame = -1
  const img = el('img', { class: 'qr', alt: 'Group QR code (changes every few seconds)' })
  // Living QR (spec v4 D4): a new frame every few seconds; screenshots go stale.
  const drawFrame = async () => {
    const frame = await makeFrame(code)
    if (frame.c === shownFrame) return
    shownFrame = frame.c
    link = joinLink(location.origin, me.userId, code, frame)
    offerOverNfc(link) // Android app: everyone can also just tap phones
    const qr = qrcode(0, 'M')
    qr.addData(link)
    qr.make()
    img.src = qr.createDataURL(6, 2)
  }
  drawFrame()

  const people = new Map() // userId -> { name, words, hostOk, theirOk, admitted, row }
  const list = el('ul', { class: 'plain stack' })
  const countdown = el('p', { class: 'muted small' })
  const qrArea = el(
    'div',
    { class: 'stack' },
    inviteMethods({
      img,
      qrText: 'Everyone here: scan this with your phone camera.',
    }),
    countdown,
  )
  let session = null
  let stopped = false

  const draw = (userId) => {
    const p = people.get(userId)
    if (!p) return
    const full = getGroup().members.length >= MAX_MEMBERS
    let action
    if (p.admitted) action = el('p', { class: 'ok', text: 'In ✓' })
    else if (p.hostOk)
      action = el('p', { class: 'muted small', text: 'Waiting for them to tap Match…' })
    else if (full)
      action = el('p', { class: 'error small', text: `Group is full (${MAX_MEMBERS}).` })
    else
      action = el('button', {
        class: 'btn',
        type: 'button',
        text: 'Words match — let in',
        onclick: () => {
          p.hostOk = true
          tryAdmit(userId)
          draw(userId)
        },
      })
    const row = el(
      'li',
      { class: 'card stack' },
      el('p', { class: 'name', text: p.name || 'Someone' }),
      el('p', { class: 'muted small', text: 'Their words' }),
      el('p', { class: 'words', text: p.words }),
      action,
    )
    if (p.row) p.row.replaceWith(row)
    else list.append(row)
    p.row = row
  }

  const tryAdmit = async (userId) => {
    const p = people.get(userId)
    if (!p || !p.verified || p.admitted || !p.hostOk || !p.theirOk) return
    p.admitted = true
    try {
      const group = admit(userId, p.name, p.bkey ?? null)
      await session.sendWelcome(userId, welcomeFor(group, (await getBkeys?.()) ?? {}))
    } catch {
      p.admitted = false
    }
    draw(userId)
  }

  const stop = () => {
    if (stopped) return
    stopped = true
    clearInterval(ticker)
    stopOfferingOverNfc()
    session?.leave()
  }

  const tick = () => {
    const left = PAIR_TTL_MS - (Date.now() - startedAt)
    if (left <= 0) {
      session?.leave()
      session = null
      stopOfferingOverNfc()
      qrArea.replaceChildren(el('p', { class: 'muted', text: 'This code expired.' }))
      return clearInterval(ticker)
    }
    if (frameCounter() !== shownFrame) drawFrame()
    const m = Math.floor(left / 60000)
    const s = String(Math.floor((left % 60000) / 1000)).padStart(2, '0')
    countdown.textContent = `Code works for ${m}:${s}. Anyone who scans it can ask to join.`
  }
  const ticker = setInterval(tick, 1000)
  tick()

  const copy = isRealApp()
    ? ''
    : el('button', {
        class: 'btn btn-quiet',
        type: 'button',
        text: 'Copy link (test builds only)',
        onclick: () => navigator.clipboard?.writeText(link).catch(() => {}),
      })

  root.replaceChildren(
    appBar({ title: getGroup().name, subtitle: 'Inviting in person' }),
    page(
      el(
        'div',
        { class: 'flow' },
        qrArea,
        copy,
        el('p', { class: 'muted small', text: 'Your words (they check these)' }),
        el('p', { class: 'words', text: me.words }),
        el('h3', { text: 'Joining' }),
        list,
        el('button', {
          class: 'btn btn-quiet',
          type: 'button',
          text: 'Done',
          onclick: () => (stop(), onDone()),
        }),
      ),
    ),
  )

  Promise.all([ceremonyChannel(code), ensureTurn()]).then(([channel]) => {
    if (stopped) return
    session = startCeremony(channel, {
      isHost: true,
      onJoin: async (userId) => {
        if (getGroup().members.includes(userId) && !people.has(userId)) return // already in
        if (!people.has(userId)) {
          // Not listed until their hello proves they scanned the live code.
          people.set(userId, {
            name: '',
            words: await fingerprint(userId),
            hostOk: false,
            verified: false,
          })
        }
        session.sendHello(userId, myName).catch(() => {})
      },
      onLeave: (userId) => {
        const p = people.get(userId)
        if (p && !p.admitted) {
          p.row?.remove()
          people.delete(userId)
        }
      },
      onHello: async (userId, name, { frame, bkey }) => {
        const p = people.get(userId)
        if (!p) return
        if (bkey) p.bkey = bkey
        if (!p.verified) {
          if (!(await isFreshFrame(code, frame))) {
            people.delete(userId)
            session.sendHello(userId, '', { stale: true }).catch(() => {})
            return
          }
          p.verified = true
        }
        p.name = cleanName(name)
        draw(userId)
      },
      onOk: (userId) => {
        const p = people.get(userId)
        if (!p) return
        p.theirOk = true
        tryAdmit(userId)
      },
      onWelcome: () => {},
      onError: () => {},
    })
  })
  return stop
}

// Scanner side: the code came from the camera (URL fragment). Returns a stop function.
export function renderCeremonyJoin(root, { me, myName, myBkey, code, onJoined, onBack }) {
  const area = el('div', { class: 'stack' }, el('p', { class: 'muted', text: 'Finding the host…' }))
  let session = null
  let hostName = ''
  let confirmed = false
  let done = false
  let whoLabel = null
  const fail = (text) => {
    if (done) return
    done = true
    clearTimeout(timer)
    session?.leave()
    area.replaceChildren(el('p', { class: 'error', text }))
  }
  const timer = setTimeout(
    () => fail("Couldn't find the host. Their code may have expired. Ask them to show it again."),
    SCAN_TIMEOUT_MS,
  )

  const showConfirm = async () => {
    clearTimeout(timer)
    const hostWords = await fingerprint(code.inviterId)
    const who = el('p', { class: 'muted small', text: `${hostName || 'Host'}’s words` })
    const status = el('p', { class: 'muted', role: 'status' })
    const matchBtn = el('button', { class: 'btn', type: 'button', text: 'They match' })
    matchBtn.addEventListener('click', async () => {
      matchBtn.disabled = true
      confirmed = true
      status.textContent = `Waiting for ${hostName || 'the host'} to let you in…`
      await session.sendOk(code.inviterId).catch(() => fail('Lost the connection. Try again.'))
    })
    area.replaceChildren(
      who,
      el('p', { class: 'words', text: hostWords }),
      el('p', { class: 'muted small', text: 'Your words (the host checks these)' }),
      el('p', { class: 'words', text: me.words }),
      el('p', {
        text: 'Compare out loud with the host. Only tap Match if their screen shows these SAME words.',
      }),
      bottomBar(matchBtn),
      status,
    )
    whoLabel = who
  }

  root.replaceChildren(
    appBar({ title: 'Joining a group', onBack: () => (fail(''), onBack()) }),
    page(el('div', { class: 'flow' }, area)),
  )

  if (code.inviterId === me.userId) {
    fail("That's your own code. The others need to scan it.")
    return () => {}
  }

  Promise.all([ceremonyChannel(code.pairSecret), ensureTurn()]).then(([channel]) => {
    if (done) return
    session = startCeremony(channel, {
      isHost: false,
      hostUserId: code.inviterId,
      onJoin: () => {
        const frame = code.frame ? { c: code.frame.c, t: code.frame.t } : {}
        Promise.resolve(myBkey?.())
          .catch(() => null)
          .then((bkey) =>
            session.sendHello(code.inviterId, myName, { ...frame, ...(bkey ? { bkey } : {}) }),
          )
          .catch(() => {})
        showConfirm()
      },
      onLeave: () => {
        if (!done) fail('The host closed the code before you were let in.')
      },
      onHello: (_userId, name, { stale }) => {
        if (stale) {
          return fail(
            "That code was a few seconds too old. Scan the live code on the host's screen.",
          )
        }
        hostName = cleanName(name)
        if (whoLabel) whoLabel.textContent = `${hostName}’s words`
      },
      onOk: () => {},
      onWelcome: async (data) => {
        if (!confirmed || done) return // never accept a group we didn't confirm
        try {
          const parsed = parseWelcome(data, { hostUserId: code.inviterId, myUserId: me.userId })
          const { id } = await groupKeys(parsed.secret)
          done = true
          session.leave()
          onJoined({ id, ...parsed })
        } catch {
          fail('Something went wrong joining. Ask the host to try again.')
        }
      },
      onError: () => {},
    })
  })
  return () => fail('')
}
