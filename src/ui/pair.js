import qrcode from 'qrcode-generator'
import { pairingChannel } from '../channels.js'
import { isRealApp, MAX_NAME, PAIR_TTL_MS } from '../config.js'
import { addContact, isBlocked } from '../contacts.js'
import { fingerprint } from '../fingerprint.js'
import {
  createPending,
  frameCounter,
  isFreshFrame,
  isPendingUsable,
  makeFrame,
  pairLink,
  parsePairCode,
} from '../pairing.js'
import { ensureTurn, startPairing } from '../room.js'
import { isAndroidApp, nfcStatus, offerOverNfc, stopOfferingOverNfc } from '../native.js'
import { appBar, el, page } from './dom.js'

const SCAN_TIMEOUT_MS = 45 * 1000
// After a failed direct-connection attempt, wait this long for a retry before giving up.
const CONNECT_GRACE_MS = 10 * 1000
const CANT_CONNECT =
  "Found your friend, but your devices couldn't connect directly. This often happens on the same Wi-Fi. Try putting one device on mobile data."

const BLOCKED = 'You removed this person earlier. Unblock them in Settings to pair again.'

const STALE_SCANNER =
  "That code was a few seconds too old. Scan the live code on your friend's screen."
const STALE_INVITER =
  'Someone used an old copy of your code (a screenshot?). Make a new one and let your friend scan it live.'

const ERRORS = {
  'room-full': 'This code is already in use. Ask your friend to show a new code.',
  'decrypt-failed': "This code doesn't match.",
}

// Shared by both sides: wait for the partner, exchange names, compare words, both confirm.
// `area` is the element this flow draws into. Returns a cancel function.
// Living QR (spec v4 D4): the scanner hands back the frame it scanned; the inviter only goes on
// if it's fresh. `frame` is the scanner's scanned frame (null on the inviter).
function runPairing(
  area,
  { pairSecret, expectUserId, frame = null, myUserId, myName, onSaved, onFail },
) {
  const isInviter = !expectUserId
  let verified = !isInviter
  let session = null
  let partnerId = null
  let theirName = ''
  let local = false
  let remote = false
  let finished = false
  let nameInput = null

  const fail = (message) => {
    if (finished) return
    finished = true
    session?.leave()
    onFail(message)
  }

  const finish = () => {
    if (finished || !local || !remote) return
    finished = true
    let contact
    try {
      contact = addContact({ userId: partnerId, name: nameInput.value || theirName, pairSecret })
    } catch (err) {
      session.leave()
      onFail(
        err.message === 'Too many contacts'
          ? 'You already have 20 friends.'
          : err.message === 'Blocked'
            ? BLOCKED
            : "Couldn't save this friend.",
      )
      return
    }
    // Give our last confirm a moment to reach the other phone before leaving the room.
    setTimeout(() => session.leave(), 1000)
    onSaved(contact)
  }

  const showConfirm = async () => {
    // Both phones list the same two lines in the same order (whoever showed the code first),
    // so the screens look identical apart from "(you)". Comparing the whole screen checks
    // both directions at once: my view of you, and your view of me.
    const iAmInviter = !expectUserId
    const [mine, theirs] = await Promise.all([fingerprint(myUserId), fingerprint(partnerId)])
    const line = (label, words, isMe) =>
      el(
        'div',
        { class: 'wordline' },
        el('p', { class: 'muted small', text: isMe ? `${label} (you)` : label }),
        el('p', { class: 'words', text: words }),
      )
    nameInput = el('input', {
      id: 'friend-name',
      type: 'text',
      autocomplete: 'off',
      maxlength: String(MAX_NAME * 2),
    })
    nameInput.value = theirName
    const matchBtn = el('button', { class: 'btn', type: 'button', text: 'They match — save' })
    const status = el('p', { class: 'muted' })
    matchBtn.addEventListener('click', async () => {
      matchBtn.disabled = true
      status.textContent = 'Waiting for your friend to tap Match…'
      try {
        await session.sendConfirm()
      } catch {
        return fail('Lost connection to your friend. Try again.')
      }
      local = true
      finish()
    })
    area.replaceChildren(
      line('Showed the code', iAmInviter ? mine : theirs, iAmInviter),
      line('Scanned the code', iAmInviter ? theirs : mine, !iAmInviter),
      el('p', {
        text: "Read both lines out loud. Only tap Match if your friend's screen shows these SAME words.",
      }),
      el('label', { for: 'friend-name', text: 'Their name (only you see this)' }),
      nameInput,
      matchBtn,
      status,
      el('button', {
        class: 'btn btn-quiet',
        type: 'button',
        text: 'Cancel',
        onclick: () => fail('Pairing cancelled.'),
      }),
    )
  }

  Promise.all([pairingChannel(pairSecret), ensureTurn()]).then(([channel]) => {
    if (finished) return
    session = startPairing(channel, {
      expectUserId,
      onPartner: (userId) => {
        if (isBlocked(userId)) return fail(BLOCKED)
        partnerId = userId
        session.sendHello(myName, frame ? { c: frame.c, t: frame.t } : {}).catch(() => {})
        if (!isInviter) showConfirm() // the inviter waits for a fresh frame in their hello
      },
      onHello: async (name, { frame: theirFrame, stale }) => {
        if (!isInviter && stale) return fail(STALE_SCANNER)
        if (isInviter && !verified) {
          if (!(await isFreshFrame(pairSecret, theirFrame))) {
            await session.sendHello('', { stale: true }).catch(() => {})
            return fail(STALE_INVITER)
          }
          verified = true
          theirName = name.slice(0, MAX_NAME * 2)
          return showConfirm()
        }
        theirName = name.slice(0, MAX_NAME * 2)
        if (nameInput && !nameInput.value) nameInput.value = theirName
      },
      onConfirm: () => {
        remote = true
        finish()
      },
      onPartnerLeft: () => fail('Your friend left before pairing finished.'),
      onMismatch: () => fail("This code doesn't match."),
      onError: (code) => {
        if (ERRORS[code]) return fail(ERRORS[code])
        // The two devices found each other via the relays but WebRTC couldn't connect them.
        // Trystero retries, so only give up if we still have no partner a bit later.
        if (code === 'peer-connect-failed' && !partnerId) {
          setTimeout(() => !partnerId && fail(CANT_CONNECT), CONNECT_GRACE_MS)
        }
      },
    })
  })

  return {
    cancel: () => fail(''),
    hasPartner: () => partnerId !== null,
  }
}

// Inviter: show a one-time QR (10 minutes), wait for the scan.
export function renderInvite(root, { me, myName, onSaved, onBack }) {
  let pending = null
  let flow = null
  let ticker = null
  const area = el('div', { class: 'stack' })

  const stop = () => {
    clearInterval(ticker)
    stopOfferingOverNfc()
    flow?.cancel()
    flow = null
  }

  const failed = (message) => {
    stop()
    area.replaceChildren(
      el('p', { class: 'error', text: message || 'Pairing stopped.' }),
      el('button', { class: 'btn', type: 'button', text: 'New code', onclick: newCode }),
    )
  }

  function newCode() {
    stop()
    pending = createPending()
    const mine = pending
    let link = ''
    let shownFrame = -1
    const img = el('img', { class: 'qr', alt: 'Pairing QR code (changes every few seconds)' })
    // Living QR: a new frame every few seconds, so a forwarded screenshot goes stale.
    const drawFrame = async () => {
      const frame = await makeFrame(mine.pairSecret)
      if (pending !== mine || frame.c === shownFrame) return
      shownFrame = frame.c
      link = pairLink(location.origin, me.userId, mine.pairSecret, frame)
      offerOverNfc(link) // Android app: the same live code, for a tap of the phones
      const qr = qrcode(0, 'M')
      qr.addData(link)
      qr.make()
      img.src = qr.createDataURL(6, 2)
    }
    drawFrame()
    const nfcHint = el('p', { class: 'muted small' })
    nfcStatus().then(({ available, enabled }) => {
      if (available && !enabled)
        nfcHint.textContent = 'Turn on NFC in Settings to pair by tapping phones.'
    })
    const countdown = el('p', { class: 'muted' })
    // Testing only (previews/localhost): the real app is QR-only, so the code can't be
    // casually copied into a text message.
    const copyBtn = isRealApp()
      ? ''
      : el('button', {
          class: 'btn btn-quiet',
          type: 'button',
          text: 'Copy link (test builds only)',
          onclick: async (event) => {
            await navigator.clipboard?.writeText(link).catch(() => {})
            event.target.textContent = 'Copied'
          },
        })
    area.replaceChildren(
      img,
      el('p', {
        text: isAndroidApp()
          ? 'Hold the backs of your phones together, or let your friend scan this code with their camera.'
          : "Ask your friend to scan this with their phone's camera. The code keeps changing: it only works live.",
      }),
      nfcHint,
      countdown,
      copyBtn,
      el('button', { class: 'btn btn-quiet', type: 'button', text: 'New code', onclick: newCode }),
    )
    const tick = () => {
      if (!isPendingUsable(pending)) return failed('This code expired.')
      if (flow?.hasPartner()) {
        stopOfferingOverNfc()
        return clearInterval(ticker)
      }
      if (frameCounter() !== shownFrame) drawFrame()
      const left = Math.max(0, PAIR_TTL_MS - (Date.now() - pending.createdAt))
      const m = Math.floor(left / 60000)
      const s = String(Math.floor((left % 60000) / 1000)).padStart(2, '0')
      countdown.textContent = `Waiting for scan… code expires in ${m}:${s}`
    }
    tick()
    ticker = setInterval(tick, 1000)
    flow = runPairing(area, {
      pairSecret: pending.pairSecret,
      myUserId: me.userId,
      myName,
      onSaved: (contact) => {
        pending.used = true // one-time: this secret now belongs to the friendship only
        stop()
        onSaved(contact)
      },
      onFail: failed,
    })
  }

  root.replaceChildren(
    appBar({ title: 'Add a friend', onBack: () => (stop(), onBack()) }),
    page(el('div', { class: 'flow' }, area)),
  )
  newCode()
  return stop
}

// Scanner: the code came from the camera (URL fragment), a tab hand-off, or a paste.
export function renderJoining(root, { me, myName, code, onSaved, onBack }) {
  let flow = null
  let timer = null
  const area = el(
    'div',
    { class: 'stack' },
    el('p', { class: 'muted', text: 'Finding your friend…' }),
  )
  const failed = (message) => {
    clearTimeout(timer)
    area.replaceChildren(el('p', { class: 'error', text: message || 'Pairing stopped.' }))
  }
  root.replaceChildren(
    appBar({ title: 'Pairing', onBack: () => (flow?.cancel(), onBack()) }),
    page(el('div', { class: 'flow' }, area)),
  )
  if (code.inviterId === me.userId) {
    failed("That's your own code. Your friend needs to scan it.")
    return () => {}
  }
  flow = runPairing(area, {
    pairSecret: code.pairSecret,
    expectUserId: code.inviterId,
    frame: code.frame,
    myUserId: me.userId,
    myName,
    onSaved: (contact) => {
      clearTimeout(timer)
      onSaved(contact)
    },
    onFail: failed,
  })
  timer = setTimeout(() => {
    if (!flow.hasPartner()) {
      flow.cancel()
      failed(
        "Couldn't find your friend. Their code may have expired or been used. Ask them to show a new code.",
      )
    }
  }, SCAN_TIMEOUT_MS)
  return () => {
    clearTimeout(timer)
    flow.cancel()
  }
}

// "Scan a code": scanning happens in the phone's own camera app (the QR is a link; our
// Permissions-Policy blocks in-app camera use). The real app is QR-only; test builds also offer
// a paste box so pairing can be tested from a laptop.
export function renderPaste(root, { onCode, onBack }) {
  const steps = el(
    'ol',
    { class: 'steps' },
    el('li', { text: "Open your phone's camera app." }),
    el('li', { text: "Point it at your friend's QR code and tap the link." }),
    el('li', {
      text: 'If it opens inside the Google app, use its menu to open it in Chrome instead.',
    }),
  )
  if (isRealApp()) {
    root.replaceChildren(
      appBar({ title: 'Scan a code', onBack }),
      page(
        el(
          'div',
          { class: 'flow' },
          steps,
          el('p', {
            class: 'muted small',
            text: 'Pair with your friend right next to you, then compare the words out loud.',
          }),
        ),
      ),
    )
    return
  }
  const input = el('textarea', { rows: '3', autocomplete: 'off', spellcheck: 'false' })
  const error = el('p', { class: 'error', role: 'alert' })
  const form = el(
    'form',
    { class: 'stack' },
    el('label', { text: 'Test builds only: paste a pairing link' }),
    input,
    error,
    el('button', { class: 'btn', type: 'submit', text: 'Join' }),
  )
  form.addEventListener('submit', (event) => {
    event.preventDefault()
    try {
      onCode(parsePairCode(input.value))
    } catch {
      error.textContent = "That doesn't look like a Campfire code." // never echo what was pasted
    }
  })
  root.replaceChildren(
    appBar({ title: 'Scan a code', onBack }),
    page(el('div', { class: 'flow' }, steps, form)),
  )
}
