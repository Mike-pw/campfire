import './styles.css'
import { registerSW } from 'virtual:pwa-register'
import { directChannel, groupChannel, groupKeys, linkChannel, recoveryChannel } from './channels.js'
import {
  CANONICAL_ORIGIN,
  isRealApp,
  LATEST_APK_CODE,
  MAX_EXTRA_RELAYS,
  MAX_MEMBERS,
  RELAYS,
} from './config.js'
import {
  addContact,
  clearMoved,
  getContact,
  isBlocked,
  metInPerson,
  listBlocked,
  listContacts,
  moveContact,
  removeContact,
  renameContact,
  sealContact,
  setNextSecret,
  unblock,
} from './contacts.js'
import { inventory, learnKeys, missingFor, validGive, validInventory } from './carry.js'
import { randomBase64url } from './crypto.js'
import qrcode from 'qrcode-generator'
import {
  combineShares,
  keyFits,
  makeCheck,
  newVaultId,
  newVaultKey,
  openNote,
  openShare,
  sealNote,
  sealShare,
  splitKey,
} from './safe.js'
import { absorb, cleanSlot, gotUpTo, makeGot, makePost, withoutGot } from './feed.js'
import {
  conversation,
  latestPerAuthor,
  capsules,
  makeCapsule,
  makeCapsulePiece,
  makeMyCapsule,
  makePin,
  pins,
  makePresent,
  makeIam,
  makeSealed,
  makeSurpriseKeys,
  makeSurpriseReveal,
  surpriseSpaces,
  draws,
  makeDraw,
  makeDrawCommit,
  makeDrawReveal,
  makeNamesDraw,
  chipIns,
  makeChipIn,
  makePledge,
  findDays,
  makeAvailability,
  makeFindDay,
  isSpecialDay,
  memoriesId,
  makeClaims,
  occurrence,
  planSections,
  rrule,
  makeNoteOrder,
  makeNoteShare,
  MAX_SHARE_LINES,
  makeNoteType,
  makeMoveCommit,
  makePostKey,
  makeMoved,
  moveCommits,
  applyChanges,
  eventEnd,
  ics,
  makeEvent,
  makeRelays,
  recommendedRelays,
  makeIntros,
  validBody as validKindBody,
  makeAddedOption,
  makeBallotKeyPost,
  makePoll,
  ballotKeys,
  polls,
  makeItems,
  keepPlan,
  makeKeep,
  makeKeepStop,
  makeList,
  lists,
  makeRsvps,
  makeRides,
  makeFlags,
  findOfPlan,
  planOfFind,
  dueLines,
  dayKey,
  lastDroveFor,
  ridesFor,
  upNext,
  mapUrl,
  plans,
  staleOwnPlans,
  upcoming,
  makeEdit,
  makeMention,
  mentionsOf,
  reactionsFor,
  refOf,
  makeProfile,
  makeReacts,
  makeReply,
  makeUnsend,
  matches,
  ownForReseed,
  singleId,
  unsentRefs,
} from './kinds.js'
import {
  circleState,
  cleanGroupSlot,
  closeCircleMembers,
  closeMembership,
  commentsFor,
  emptyGroupSlot,
  fitGroupSlot,
  makeComment,
  makeTopic,
  notYetMet,
  TOPIC_KEY_RE,
  topicList,
  validateGroupSlot,
  validCarriedPost,
  validGroupBody,
} from './forum.js'
import {
  applyMove,
  getGroup,
  inviteFor,
  listGroups,
  parseWelcome,
  removeGroup,
  saveGroup,
} from './groups.js'
import { fingerprint } from './fingerprint.js'
import {
  isFreshFrame,
  makeFrame,
  parsePairCode,
  recoverLink,
  takePairFragment,
  vaultLink,
} from './pairing.js'
import {
  ensureTurn,
  isOnline,
  joinChannel,
  leaveAll,
  holdWrites,
  leaveChannel,
  loadIdentity,
  onError,
  onlineMembers,
  postToChannel,
  pruneOwnSlots,
  clearOwnSlots,
  connectivity,
  seedOwnSlot,
  sendCarry,
  sendDirect,
  sendEnv,
  useExtraRelays,
  workingRelays,
  everyoneHere,
  setGot,
  setOwnSlot,
  setSingle,
  unsendFromChannel,
  ownSlot,
  joinMoveRoom,
  inRoom,
  sendToFriend,
  sendMoveOk,
  startMoveRoom,
} from './room.js'
import {
  forgetCutoff,
  forgetReadMark,
  getName,
  getDelivered,
  getReadMarks,
  getRetentionDays,
  getRetentionMs,
  agreedToRelay,
  relayAsked,
  setRelay,
  getFace,
  getActivity,
  touchActivity,
  getExtraRelays,
  setExtraRelays,
  markDelivered,
  markRead,
  read,
  setFace,
  setForgetCutoff,
  setName,
  setRetentionDays,
  write,
  readSecure,
  writeSecure,
  useSecureStore,
} from './store.js'
import { el, fadeIn, leavingCampfire, setFaceLookup, sheet, shortTime } from './ui/dom.js'
import { renderFace } from './ui/face.js'
import { renderSearch } from './ui/search.js'
import { renderComeByForm, renderPlan, renderPlanForm } from './ui/plans.js'
import { renderFind, renderFindForm } from './ui/findday.js'
import { renderWhere } from './ui/where.js'
import { renderCapsule, renderCapsuleForm } from './ui/capsule.js'
import { renderChip, renderChipForm } from './ui/chipin.js'
import { renderDraw, renderDrawForm } from './ui/draws.js'
import { renderSpace, renderSurpriseForm } from './ui/surprise.js'
import { renderList, renderListForm } from './ui/lists.js'
import { renderJustMe } from './ui/justme.js'
import { renderPoll, renderPollForm } from './ui/polls.js'
import { linkSecret, newBallotKey, openSealed, sealFor } from './ballot.js'
import { drawOrder, matchNames, newCommit, revealMatches } from './draws.js'
import { openCapsule, sealCapsule } from './capsule.js'
import {
  MAX_SURPRISE_MEMBERS,
  newSurpriseKey,
  openInner,
  replaceTag,
  sealInner,
} from './surprise.js'
import { createPollNet } from './pollnet.js'
import {
  chatParts,
  checkMoveProof,
  checkReveal,
  makeBackup,
  moveCommit,
  moveProof,
  newMoveSecret,
  openHandover,
  openMove,
  pairScope,
  sealHandover,
  sealMove,
  validChatPart,
  validCommit,
  moveReveal,
} from './moving.js'
import { renderMoveFrom, renderMoveHere } from './ui/restore.js'
import * as mailbox from './mailbox.js'
import * as mailchain from './mailchain.js'
import { createRelayPool } from './relaypool.js'
import { renderHelping } from './ui/helping.js'
import { renderCeremonyHost, renderCeremonyJoin, renderStartGroup } from './ui/ceremony.js'
import { renderChat } from './ui/chat.js'
import { renderFriend } from './ui/friend.js'
import { renderGroup, renderGroupInfo, renderNewTopic, renderTopic } from './ui/group.js'
import { renderVault } from './ui/vaultui.js'
import { USER_ID_RE } from './pairing.js'
import { renderHome } from './ui/home.js'
import { renderNetPanel } from './ui/netpanel.js'
import { renderInvite, renderJoining } from './ui/pair.js'
import { renderScan } from './ui/scan.js'
import { renderSettings } from './ui/settings.js'
import { renderWelcome } from './ui/welcome.js'
import { newPostKey, postBytes, sign, verify, votesBytes } from './signing.js'
import { keyFromPost, proveKey } from './idproof.js'
import { resealedSecret } from './pairkeys.js'
import {
  appVersionCode,
  canShareApp,
  clearNotifications,
  confirmOwner,
  holdFlame,
  isFlame,
  isAndroidApp,
  setHoldFlame,
  addToCalendarNative,
  latestAppCode,
  openUpdate,
  shareApp,
} from './native.js'
import { needsTheApp, platform } from './platform.js'
import { renderGetApp, renderGiveApp } from './ui/getapp.js'
import { startUptimeLog } from './uptime.js'
import { openVault } from './vault.js'

const VERSION = import.meta.env.CAMPFIRE_VERSION ?? 'dev'
const REJOIN_AFTER_MS = 5000
const PRUNE_EVERY_MS = 60 * 1000
// Plain-language messages: what happened, and what happens next. Never error codes.
const FRIENDLY_ERRORS = {
  'relay-failed': 'The fire is flickering: having trouble finding your friends. Still trying…',
  'peer-connect-failed':
    "Couldn't reach a friend's phone just now. Still trying; switching between Wi-Fi and mobile data can help.",
}
const OFFLINE =
  'The fire went out: you’re offline. Your messages wait safely on this phone and go out when you’re back online.'

const app = {
  me: null, // { userId, peerId, persistence }
  pendingCode: null, // a scanned code that arrived before startup finished
  words: '',
  channels: new Map(), // channel.id -> channel (1:1 rooms we're in)
  wordsById: new Map(), // contact userId -> 'word-word-word'
  // channel.id -> Map of every post (ours and theirs) within the retention window. Loaded from
  // and saved to the encrypted on-device vault; keeps messages on screen while a friend is away.
  seen: new Map(),
  vault: null, // vault.js, or null if this browser can't store (then memory only)
  keeping: new Map(), // libraries this phone helps keep: `${channelId}|${listKey}` -> snapshot
  postKey: null, // { privateKey (non-extractable), pub } for signing group posts (spec v4 D2)
  // group id -> { slots: Map userId -> latest slot, votes: Map userId -> {topicKey: ±1} }
  groups: new Map(),
  // group id -> { from, fromName, group } : vouch invites from friends, not yet joined
  invites: new Map(),
  // iid -> { from, fromName, who, name, secret } : introductions from friends, not yet accepted
  intros: new Map(),
  mySlots: new Map(), // gid -> my own group record (also when not in the group room)
  update: false, // a newer Android app is out (until "Later", for this session)
  cleanup: () => {}, // stops timers of the current screen
  refresh: () => {}, // redraws the current screen after a post or presence change
}
const screen = () => document.getElementById('screen')

// `name` marks the screen on <body> (data-screen) for the few styles that depend on it.
function show(render, name = '') {
  app.cleanup()
  app.refresh = () => {}
  const before = `${document.body.dataset.screen}|${screen().querySelector('.appbar-title')?.textContent}`
  document.body.dataset.screen = name
  app.cleanup = render(screen()) || (() => {})
  // A soft fade when the screen really changes (not when the same one is drawn again).
  const after = `${name}|${screen().querySelector('.appbar-title')?.textContent}`
  if (after !== before || app.fadeNext) fadeIn(screen().querySelector('.page') ?? screen())
  app.fadeNext = false
}

function boot() {
  // Frame-busting (defence in depth; production also sends frame-ancestors 'none').
  // If we're embedded anywhere, render nothing interactive.
  if (window.top !== window.self) {
    const p = document.createElement('p')
    p.className = 'framed'
    p.textContent = 'Open Campfire directly.'
    document.body.replaceChildren(p)
    return
  }

  // Identity and contacts live per origin: warn on previews/localhost so nobody pairs there
  // by mistake and then wonders where their contacts went.
  document.getElementById('preview').hidden = location.origin === CANONICAL_ORIGIN

  setupServiceWorker()

  // One app per platform: phones in a browser get the "get the app" page and nothing else
  // starts (no identity, no network). Previews/localhost: ?getapp=android|ios shows it for tests.
  const kind = isRealApp()
    ? platform()
    : `${new URLSearchParams(location.search).get('getapp') ?? ''}-browser`

  // Strip a pairing code from the URL before anything else can see or keep it.
  const code = takePairFragment()
  if (needsTheApp(kind)) {
    return renderGetApp(screen(), {
      kind,
      scanned: Boolean(code),
      usedBrowserBefore: listContacts().length > 0,
    })
  }
  setupInstallButton()
  if (!navigator.locks) return start(code)
  // One active tab per device: two tabs would share one identity and fight over the rooms.
  // A pairing link always takes over (steal): pair right here, where the person is looking.
  // Handing the code to a backgrounded app doesn't work on Android, which freezes it and
  // can't bring it to the front.
  // In the Android app there is only ever one Campfire that matters: the newest one started
  // (its screen, or its background copy after being swiped away: hold the flame). It takes over.
  const takeOver = code || isAndroidApp()
  claimLock(takeOver ? { steal: true } : { ifAvailable: true }, code)
}

function claimLock(options, code) {
  navigator.locks
    .request('campfire-active', options, (lock) => {
      if (!lock) return showOtherTab()
      start(code)
      return new Promise(() => {}) // hold the lock for this tab's lifetime
    })
    .catch(stepAside)
}

function showMessage(text, ...extra) {
  screen().replaceChildren(
    el('div', { class: 'empty' }, el('p', { class: 'muted', text }), ...extra),
  )
}

function showOtherTab() {
  showMessage(
    'Campfire is open in another tab.',
    el('button', {
      class: 'btn',
      type: 'button',
      text: 'Continue here',
      onclick: () => claimLock({ steal: true }, null),
    }),
  )
}

// Another tab took over (e.g. a scanned pairing link). Leave our rooms; when this window is
// shown again and the other tab has gone, reload to take over again (with any new friend).
function stepAside() {
  leaveAll()
  showMessage('Campfire moved to another tab.')
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible') return
    navigator.locks.request('campfire-active', { ifAvailable: true }, (lock) => {
      if (lock) location.reload()
    })
  })
}

function start(code) {
  window.addEventListener('pagehide', leaveAll)
  // A pairing link opened while Campfire is already open in this tab only changes the #hash.
  window.addEventListener('hashchange', () => {
    const fresh = takePairFragment()
    if (!fresh) return
    // Still starting up (e.g. the Android app was opened by a scanned code): keep it for later.
    if (!app.me) app.pendingCode = fresh
    else openCode(fresh)
  })
  document.addEventListener('visibilitychange', rejoinIfQuiet)
  const banner = document.getElementById('status')
  let hideTimer = null
  const showBanner = (errCode) => {
    if (!navigator.onLine) return // the offline message already explains it
    banner.textContent = FRIENDLY_ERRORS[errCode]
    banner.hidden = false
    clearTimeout(hideTimer)
    hideTimer = setTimeout(() => (banner.hidden = true), 6000)
  }
  // Offline: stays up until the connection is back (then a short "back" note).
  const showOnline = () => {
    clearTimeout(hideTimer)
    if (!navigator.onLine) {
      banner.textContent = OFFLINE
      banner.hidden = false
      return
    }
    if (banner.textContent !== OFFLINE) return
    banner.textContent = 'The fire’s back: you’re online again.'
    hideTimer = setTimeout(() => (banner.hidden = true), 4000)
  }
  window.addEventListener('offline', showOnline)
  window.addEventListener('online', showOnline)
  showOnline()
  onError((errCode, channelId) => {
    if (!FRIENDLY_ERRORS[errCode]) return // other codes: net panel only
    if (errCode !== 'peer-connect-failed') return showBanner(errCode)
    // Trystero reports this per attempt; when both phones dial at once, one attempt can fail
    // while the other succeeds. Only warn if that friend is still unreachable a bit later.
    // (Pairing has its own messages.)
    if (!app.channels.has(channelId)) return
    setTimeout(() => !anyoneHere(channelId) && showBanner(errCode), 4000)
  })
  if (!getName()) {
    return show((root) =>
      renderWelcome(root, { onDone: () => afterName(code), onRestore: () => openMoveHere(code) }),
    )
  }
  afterName(code)
}

// The one switch: carry for anyone, with Campfire open or (Android) closed.
async function chooseRelay(on) {
  setRelay(on)
  await setHoldFlame(on).catch(() => {})
}

async function afterName(code) {
  // Asked once (D11). The background copy has no screen: it carries nothing until agreed.
  if (!relayAsked() && !isFlame()) {
    const background = (await holdFlame()) !== null
    return show((root) =>
      renderHelping(root, {
        background,
        onChoose: async (on) => {
          await chooseRelay(on)
          afterName(code)
        },
      }),
    )
  }
  showMessage('Lighting the fire…')
  try {
    // TURN credentials load in parallel; without them we still try direct connections.
    ;[app.me] = await Promise.all([loadIdentity(), ensureTurn()])
  } catch {
    return showMessage("Couldn't load your identity. Try reopening Campfire.")
  }
  app.words = await fingerprint(app.me.userId)
  await loadStoredMessages()
  await loadKeeping()
  await loadShares()
  app.startedAt = Date.now()
  startPollNet() // before groups connect: their rooms hand ballots to it
  useExtraRelays(getExtraRelays(MAX_EXTRA_RELAYS)) // before any room is joined
  await loadEnvPool()
  // This device's post-signing key (kept in the vault; a fresh one each session without it).
  app.postKey = app.vault?.postKey ?? (await newPostKey())
  app.keyProof = await proveKey(app.postKey.pub).catch(() => null)
  forgetUnprovenKeys()
  await startMoveSecret()
  // Preview builds only (never the real site or app): a handle for testing.
  if (!isRealApp()) {
    globalThis.campfireDebug = {
      publishCommits,
      publishGroupMoves,
      // Mark members as met in person in a group (to test private group links).
      markMet: (gid, ids) => {
        const g = getGroup(gid)
        if (g) saveGroup({ ...g, inPerson: [...new Set([...(g.inPerson ?? []), ...ids])] })
        return connectLinks(gid)
      },
      links: () => [...app.channels.keys()].filter((id) => id.startsWith('link:')),
      // Friendships: sealed or not (no secrets), and whether one is the given test code's secret.
      friends: (codeSecret = '') =>
        listContacts().map((c) => ({
          name: c.name,
          sealed: Boolean(c.sealed),
          waiting: Boolean(c.next),
          introduced: Boolean(c.via),
          isCodeSecret: c.pairSecret === codeSecret,
        })),
      groupKeys: () =>
        listGroups().map((g) => ({
          group: g.name,
          keys: Object.keys(g.keys ?? {}).length,
          members: g.members.length,
        })),
      // Seal a test capsule in a group that opens in `seconds` (the form only allows future days).
      capsuleSoon: (gid, title, text, seconds = 20) =>
        createCapsule(gchan(gid), { title, text, opens: Date.now() + seconds * 1000 }),
      // Is my commitment out in each group? (no secrets: whether it exists and how old)
      commits: () =>
        listGroups().map((g) => ({
          group: g.name,
          ended: Boolean(g.endedAt),
          published: Boolean(myLatest(gchan(g.id), 'mvc')),
          canPublish: Boolean(app.moveSecret),
        })),
    }
  }
  await Promise.all([...listContacts().map(connect), ...listGroups().map(connectGroup)])
  // Friendships waiting to be sealed: wait under the next secret too.
  for (const c of listContacts()) if (c.next && !c.sealed) waitUnder(c).catch(() => {})
  announceMove()
  // Time capsules whose day has come: release my pieces (also checked as group news arrives).
  // Notes I've shared elsewhere follow changes others make where they live, within a minute.
  setInterval(() => {
    for (const g of listGroups()) tendCapsules(g.id).catch(() => {})
    tendShares()
  }, 60_000)
  await scanInvites()
  scanIntros()
  sweepEnded()
  setInterval(applyRetention, PRUNE_EVERY_MS)
  // Keep my plans alive past retention (after friends' slots have had a minute to arrive).
  setTimeout(resharePlans, 60_000)
  setInterval(checkInWithEmbers, EMBER_CHECK_EVERY_MS)
  // Relays: tell friends which work for me, and remember what they recommend (D6).
  setTimeout(shareRelays, 120_000)
  setInterval(shareRelays, 6 * 60 * 60 * 1000)
  setInterval(resharePlans, 6 * 60 * 60 * 1000)
  setInterval(() => relayPool.offerAll(), 10 * 60 * 1000)
  startUptimeLog(connectivity)
  checkForUpdate()
  const scanned = code || app.pendingCode
  app.pendingCode = null
  // No notifications (V1 decision D2). Clear any that the 0.4.0 app left behind; tapping an old
  // one still opens its conversation.
  for (const c of listContacts()) clearNotifications(`direct:${c.userId}`)
  for (const g of listGroups()) clearNotifications(`group:${g.id}`)
  globalThis.campfireOpen = openConversation
  if (globalThis.campfirePendingOpen) {
    const pending = globalThis.campfirePendingOpen
    globalThis.campfirePendingOpen = null
    return openConversation(pending)
  }
  if (scanned && openCode(scanned)) return
  goHome()
}

// Older Android app than the one on the website? Offer it on the home screen.
// Bundled apps (0.5.0+) ask the website for the newest version; older ones load the website,
// whose LATEST_APK_CODE is current anyway. No website? No prompt, and the app keeps working.
async function checkForUpdate() {
  const code = await appVersionCode()
  if (code === null) return
  const latest = (await latestAppCode()) ?? LATEST_APK_CODE
  if (code >= latest) return
  app.update = true
  app.refresh()
}

// A scanned code: add a friend (#pair=) or join a group ceremony (#join=). Never echoes it.
function openCode(raw) {
  let code
  try {
    code = parsePairCode(raw)
  } catch {
    return false
  }
  return routeCode(code)
}

// A parsed code: friend pairing, group ceremony, or helping open a vault.
function routeCode(code) {
  if (code.type === 'join') openCeremonyJoin(code)
  else if (code.type === 'recover') openMoveFrom(code)
  else if (code.type === 'vault') {
    const group = listGroups().find((g) => vaultOf(g.id)?.holders.includes(code.inviterId))
    if (group) helpOpenScreen(code, group.id)
    else goHome()
  } else openJoining(code)
  return true
}

// Decrypt what this device kept, dropping anything past retention, forgotten, or belonging to
// a conversation that no longer exists.
async function loadStoredMessages() {
  app.vault ??= await openVault()
  if (!app.vault) return
  // Contacts' and groups' secrets, kept encrypted (moved out of plain localStorage once).
  await useSecureStore(app.vault)
  const keepFrom = Date.now() - getRetentionMs()
  await app.vault.pruneBefore(keepFrom).catch(() => {})
  const live = new Set([
    SELF, // "Just me": kept until you remove it
    ...listContacts().map((c) => `direct:${c.userId}`),
    ...listGroups().map((g) => `group:${g.id}`),
  ])
  const stored = await app.vault.loadAll().catch(() => new Map())
  for (const [channelId, posts] of stored) {
    if (!live.has(channelId)) {
      app.vault.forgetChannel(channelId).catch(() => {})
      continue
    }
    const cutoff = channelId === SELF ? 0 : forgetCutoff(channelId)
    const seen = seenFor(channelId)
    for (const p of posts) {
      if ((p.ts < keepFrom && channelId !== SELF) || p.ts <= cutoff) continue
      if (p.kind === 'votes') {
        const st = gstate(channelId.slice(6))
        const v2 = p.body && typeof p.body.vt === 'number'
        st.votes.set(p.userId, v2 ? p.body.votes : p.body)
        if (v2 && p.body.vsig) st.voteMeta.set(p.userId, p.body)
      } else seen.set(`${p.userId}:${p.id}`, p)
    }
  }
}

// Every minute (and when the setting changes): drop what's past retention everywhere.
function applyRetention() {
  const keepMs = getRetentionMs()
  const keepFrom = Date.now() - keepMs
  for (const [channelId, seen] of app.seen) {
    if (channelId.startsWith('self:')) continue // "Just me" stays until you remove it
    // Libraries are kept by agreement: their posts stay on screen past retention (each post
    // still expires after 30 days; keepers re-issue what's needed).
    const libraries = libraryRefs(channelId)
    for (const [key, p] of seen) {
      if (p.ts < keepFrom && !libraries?.has(p.body?.list ?? `${p.userId}:${p.body?.lid}`))
        seen.delete(key)
    }
  }
  app.vault?.pruneBefore(keepFrom).catch(() => {})
  pruneOwnSlots(keepMs)
}

const libraryRefs = (channelId) =>
  new Set(
    listsIn(channelId)
      .filter((l) => l.kept || l.stay)
      .map((l) => l.key),
  )

const seenFor = (channelId) => {
  if (!app.seen.has(channelId)) app.seen.set(channelId, new Map())
  return app.seen.get(channelId)
}

// A friend arriving/leaving or a new post redraws whatever is on screen.
const channelHandlers = (channelId) => ({
  onPresence: (here) => {
    if (here) offerEnvelopes(channelId, channelId.slice(7))
    if (here) shareGroupsWith(channelId.slice(7))
    if (here) {
      const friend = getContact(channelId.slice(7))
      fresh.start(channelId.slice(7), Boolean(friend && !friend.sealed)).catch(() => {})
    }
    if (here) (sentCommits.delete(channelId.slice(7)), shareMoveCommits())
    app.refresh()
  },
  onGroupSlot: (userId, data) => receiveFriendSlot(userId, data),
  onGroupAct: (userId, data) => receiveFriendAct(userId, data),
  onMoveHello: (userId, data) => acceptMove(channelId, userId, data).catch(() => {}),
  onMoveCommit: (userId, data) => keepMoveCommit(userId, data?.c),
  onMbFresh: (userId, data) => fresh.receive(userId, data).catch(() => {}),
  onEnvHave: (userId, ids) => relayPool.onHave(channelId, userId, ids),
  onEnvSync: (userId, ids) => relayPool.onSync(channelId, userId, ids),
  onEnvGive: (userId, envs) => relayPool.onGive(userId, envs).catch(() => {}),
  onEnvPass: (userId, list) => relayPool.onPass(userId, list).catch(() => {}),
  onFeed: (userId, slot) => {
    const theirs = userId !== app.me.userId // our own slot comes back through here too
    // Their 'got' tells us how far our messages reached their phone ("Delivered").
    if (theirs && markDelivered(channelId, gotUpTo(slot))) app.refresh()
    const fresh = absorb(seenFor(channelId), userId, withoutGot(slot), forgetCutoff(channelId))
    if (!fresh.length) return
    const talk = fresh.filter((p) => ['text', 'reply', 'event'].includes(p.kind))
    if (talk.length) touchActivity(channelId.slice(7), Math.max(...talk.map((p) => p.ts)))
    if (theirs) acknowledge(channelId)
    app.vault?.save(channelId, fresh).catch(() => {})
    if (fresh.some((p) => p.kind === 'unsend')) purgeUnsent(channelId)
    if (fresh.some((p) => p.kind === 'invite')) scanInvites().then(() => app.refresh())
    if (fresh.some((p) => p.kind === 'intro')) (scanIntros(), app.refresh())
    app.refresh()
  },
})

// Unsent messages are deleted from this phone, not just hidden (CAMPFIRE_V1.md 5.4).
function purgeUnsent(channelId) {
  const seen = seenFor(channelId)
  for (const ref of unsentRefs([...seen.values()])) {
    if (!seen.delete(ref)) continue
    const [userId, id] = ref.split(':')
    app.vault?.remove(channelId, userId, id).catch(() => {})
  }
}

// ---- 1:1 chat actions ------------------------------------------------------------------------

const chatView = (channelId) =>
  conversation([...seenFor(channelId).values()], {
    me: app.me.userId,
    now: Date.now(),
    keepMs: getRetentionMs(),
  })

// Messages I wrote on a phone I moved from: shown as mine, but `before` (they can't be edited
// or unsent from here: that needs the id they were written under).
function asMine(items) {
  const old = myOldIds()
  if (!old.size) return items
  const me = app.me.userId
  return items.map((i) => {
    const quote = i.quote && old.has(i.quote.userId) ? { ...i.quote, userId: me } : i.quote
    return old.has(i.userId) ? { ...i, userId: me, before: true, quote } : { ...i, quote }
  })
}

const myLatest = (channelId, kind) =>
  latestPerAuthor([...seenFor(channelId).values()], kind).get(app.me.userId)

// Post into a 1:1 chat, and give friends a sealed copy if the friend is away.
const postDirect = async (channelId, post) => {
  await postToChannel(channelId, getName(), post, getRetentionMs())
  alsoCarry(channelId, post)
}

const chatActions = (channelId) => ({
  onSend: (text) => postDirect(channelId, makePost(text, Date.now())),
  onReply: (ref, text) => postDirect(channelId, makeReply(ref, text, Date.now())),
  onEdit: (key, text) => {
    const original = seenFor(channelId).get(key)
    if (!original || original.userId !== app.me.userId) throw new Error('Not yours')
    return postDirect(channelId, makeEdit(original, text, Date.now()))
  },
  onUnsend: async (key) => {
    const target = seenFor(channelId).get(key)
    if (!target || target.userId !== app.me.userId) return
    const unsend = makeUnsend(target, Date.now())
    await unsendFromChannel(channelId, getName(), target.id, unsend, getRetentionMs())
    alsoCarry(channelId, unsend)
    purgeUnsent(channelId)
    app.refresh()
  },
  onReact: async (ref, emoji) => {
    const post = makeReacts(myLatest(channelId, 'reacts')?.body.on, ref, emoji, Date.now())
    await setSingle(channelId, getName(), post, getRetentionMs())
    alsoCarry(channelId, post)
  },
})

// Tell a friend how far their messages have reached this phone (1:1 "Delivered").
const acked = new Map() // channelId -> upTo we last wrote this session
function acknowledge(channelId) {
  const friendId = channelId.slice(7)
  let upTo = 0
  for (const p of seenFor(channelId).values()) if (p.userId === friendId && p.ts > upTo) upTo = p.ts
  if (!upTo || (acked.get(channelId) ?? 0) >= upTo) return
  acked.set(channelId, upTo)
  const got = makeGot(upTo, Date.now())
  setGot(channelId, getName(), got, getRetentionMs()).catch(() => acked.delete(channelId))
  alsoCarry(channelId, got) // "Delivered" can travel via friends too
}

// ---- 1:1 envelopes carried by friends (mailbox.js) -------------------------------------------

// The sealed envelopes I carry for anyone (relaypool.js), and my own until they expire.
let envSaveTimer = null
let envSaveAt = Infinity
const relayPool = createRelayPool({
  me: () => app.me.userId,
  now: () => Date.now(),
  canRelay: agreedToRelay,
  here: everyoneHere,
  send: (room, kind, userId, data) => sendEnv(room, kind, userId, data).catch(() => {}),
  deliver: openIfMine,
  // My own are saved right away; others' in batches (the whole pool is one sealed record).
  changed: (mine) => {
    const at = Date.now() + (mine ? 1000 : 15_000)
    if (at >= envSaveAt) return
    clearTimeout(envSaveTimer)
    envSaveAt = at
    envSaveTimer = setTimeout(() => {
      envSaveAt = Infinity
      app.vault?.saveShare('mailbox-v2', relayPool.dump()).catch(() => {})
    }, at - Date.now())
  },
})
async function loadEnvPool() {
  const saved = await app.vault?.getShare('mailbox-v2').catch(() => null)
  if (saved) return relayPool.load(saved)
  // Before D11 the pool didn't say whose envelopes were mine.
  const old = await app.vault?.getShare('mailbox-v1').catch(() => null)
  if (Array.isArray(old)) relayPool.load(old.map((env) => ({ env, from: 'before' })))
}

// Changing keys (mailchain.js): each friendship's chain, by friend's userId. Kept on this phone
// only, never in the backup. Old day keys are stepped past (destroyed) once a day.
const CHAINS_KEY = 'campfire.mailchain.v1'
const readChains = () => {
  try {
    return mailchain.cleanChains(JSON.parse(readSecure(CHAINS_KEY) ?? '{}'))
  } catch {
    return {}
  }
}
function saveChains(chains) {
  writeSecure(CHAINS_KEY, JSON.stringify(chains))
  tagCache.at = 0 // watch for the new tags
}
let chainsDay = -1
async function chainsToday() {
  const today = mailbox.dayOf(Date.now())
  const chains = readChains()
  if (chainsDay === today) return chains
  const next = {}
  for (const [id, entry] of Object.entries(chains)) next[id] = await mailchain.advance(entry, today)
  saveChains(next)
  chainsDay = today
  return next
}

// Tags addressed to me (friends × recent days), refreshed hourly and when friends change.
let tagCache = { at: 0, count: -1, map: new Map() }
async function myTags() {
  const contacts = listContacts()
  if (Date.now() - tagCache.at > 60 * 60 * 1000 || tagCache.count !== contacts.length) {
    const map = await mailbox.myTags(contacts, Date.now(), await chainsToday())
    tagCache = { at: Date.now(), count: contacts.length, map }
  }
  return tagCache.map
}

// After posting in a 1:1 chat while the friend is away: seal a copy and hand it to everyone here.
// With today's key of our chain; the old fixed key only for a friend who never had a chain.
async function alsoCarry(channelId, post) {
  if (!channelId.startsWith('direct:') || isOnline(channelId) || isHeld(channelId)) return
  const contact = getContact(channelId.slice(7))
  if (!contact) return
  try {
    const now = Date.now()
    const entry = (await chainsToday())[contact.userId]
    const key = await mailchain.sealKey(entry, mailbox.dayOf(now))
    if (key === null) return // waiting for fresh keys: it arrives directly when we next meet
    const dayKey = key === 'v1' ? null : key
    relayPool.addMine(await mailbox.seal(contact.pairSecret, app.me.userId, post, now, dayKey))
  } catch {
    // not carried this time; it still goes directly
  }
}

// Fresh keys when we meet (once a day per friendship), over our 1:1 link.
const fresh = mailchain.freshExchange({
  today: () => mailbox.dayOf(Date.now()),
  read: (friendId) => readChains()[friendId],
  write: (friendId, entry) => saveChains({ ...readChains(), [friendId]: entry }),
  send: (friendId, data) => sendDirect(`direct:${friendId}`, 'mbfresh', data),
  secretOf: (friendId) => getContact(friendId)?.pairSecret ?? null,
  onEpoch: (friendId, epoch) => reseal(friendId, epoch).catch(() => {}),
})

// ---- Sealing a friendship (docs/WHO_CAN_READ.md, "Friends") ----------------------------------
// A friendship whose secret someone else could know (paired with an older app, or introduced by
// a friend, who made the secret) posts nothing to its room. The first time our phones are online
// together they make a fresh key chain (above); its first key gives the next secret, we each
// wait for the other in that secret's room, and the moment we meet there it's ours for good.

const nextChan = (friendId) => `next:${friendId}`
const isHeld = (channelId) => {
  if (!channelId.startsWith('direct:')) return false
  const c = getContact(channelId.slice(7))
  return Boolean(c) && !c.sealed
}
// A post written while held: kept here (as our own slot's echo would have), published on sealing.
function keepHeld(channelId, post) {
  if (post.kind === 'got') return
  const fresh = absorb(seenFor(channelId), app.me.userId, { posts: [post] }, 0)
  if (!fresh.length) return
  app.vault?.save(channelId, fresh).catch(() => {})
  if (post.kind === 'unsend') purgeUnsent(channelId)
  app.refresh()
}
holdWrites(isHeld, keepHeld)

async function reseal(friendId, epoch) {
  const c = getContact(friendId)
  if (!c || c.sealed) return
  const next = await resealedSecret(epoch, c.pairSecret)
  if (c.next === next) return
  await waitUnder(setNextSecret(friendId, next))
}

// Join the room of the next secret and wait for the friend there.
async function waitUnder(contact) {
  if (!contact?.next || contact.sealed) return
  const id = nextChan(contact.userId)
  await leaveChannel(id).catch(() => {}) // a newer secret replaces one we were waiting under
  const channel = await directChannel(app.me.userId, { ...contact, pairSecret: contact.next })
  channel.id = id
  channel.handlers = {
    onPresence: (here) => here && sealWith(contact.userId).catch(() => {}),
    onFeed: () => {}, // nothing is posted here: once we meet, it becomes our 1:1 room
  }
  channel.reseed = () => {}
  app.channels.set(id, channel)
  joinChannel(channel, channel.handlers)
}

async function sealWith(friendId) {
  const before = getContact(friendId)
  if (!before?.next) return
  const sealed = sealContact(friendId)
  const channelId = `direct:${friendId}`
  await leaveChannel(nextChan(friendId)).catch(() => {})
  app.channels.delete(nextChan(friendId))
  await leaveChannel(channelId).catch(() => {})
  app.channels.delete(channelId)
  await connect(sealed) // its reseed publishes what was kept while held
  app.refresh()
}

// Someone arrived in a room: tell them which envelopes I have (they send what I lack, and v.v.).
const offerEnvelopes = (channelId, userId) => relayPool.offer(channelId, userId)

// An envelope arrived: open it if it's for me (quietly; nobody learns which).
async function openIfMine(env) {
  const contact = (await myTags()).get(env.tag)
  const opened = contact ? await mailbox.open(contact, env) : null
  if (opened) takeCarriedPost(`direct:${contact.userId}`, contact.userId, opened.post)
}

// A friend's post that came in an envelope: same checks as from their own slot.
function takeCarriedPost(channelId, friendId, post) {
  if (post?.kind === 'got') {
    if (markDelivered(channelId, gotUpTo({ posts: [post] }))) app.refresh()
    return
  }
  const slot = cleanSlot({ v: 1, name: 'x', posts: [post] }, Date.now())
  const fresh = absorb(seenFor(channelId), friendId, slot, forgetCutoff(channelId))
  if (!fresh.length) return
  touchActivity(friendId, Math.max(...fresh.map((p) => p.ts)))
  acknowledge(channelId)
  app.vault?.save(channelId, fresh).catch(() => {})
  if (fresh.some((p) => p.kind === 'unsend')) purgeUnsent(channelId)
  if (fresh.some((p) => p.kind === 'invite')) scanInvites().then(() => app.refresh())
  if (fresh.some((p) => p.kind === 'intro')) scanIntros()
  app.refresh()
}

// ---- Vouching: a friend you met in person brings you into a group ------------------------

const DISMISSED_KEY = 'campfire.invites.dismissed.v1'
const dismissed = () => {
  try {
    const list = JSON.parse(readSecure(DISMISSED_KEY) ?? '[]')
    return new Set(Array.isArray(list) ? list : [])
  } catch {
    return new Set()
  }
}
const dismissInvite = (gid) => {
  writeSecure(DISMISSED_KEY, JSON.stringify([...dismissed(), gid].slice(-50)))
  app.invites.delete(gid)
}

// Invites only count from contacts (people you paired with in person), in your 1:1 room.
// ---- Introductions (one level, CAMPFIRE_V1.md 5.4 `intro`) ----------------------------------

const INTROS_DISMISSED = 'campfire.intros.dismissed.v1'
const dismissedIntros = () => {
  try {
    const list = JSON.parse(readSecure(INTROS_DISMISSED) ?? '[]')
    return new Set(Array.isArray(list) ? list : [])
  } catch {
    return new Set()
  }
}
const dismissIntro = (iid) => {
  writeSecure(INTROS_DISMISSED, JSON.stringify([...dismissedIntros(), iid].slice(-100)))
  app.intros.delete(iid)
}

// Only friends I met in person can introduce me to someone (one level: an introduced friend's
// introductions are ignored), and only to people I don't already know or have blocked.
function scanIntros() {
  const skip = dismissedIntros()
  app.intros.clear()
  for (const c of listContacts()) {
    if (!metInPerson(c)) continue
    for (const p of seenFor(`direct:${c.userId}`).values()) {
      if (p.kind !== 'intro' || p.userId !== c.userId || !validKindBody('intro', p.body)) continue
      const { iid, who, name, secret } = p.body
      if (skip.has(iid) || who === app.me.userId || getContact(who) || isBlocked(who)) continue
      app.intros.set(iid, { from: c.userId, fromName: c.name, who, name, secret })
    }
  }
}

// "Sam, meet Alex": both must be friends I met in person.
async function introduce(a, b) {
  if (!metInPerson(a) || !metInPerson(b) || a.userId === b.userId) throw new Error('Not allowed')
  const { toA, toB } = makeIntros(a, b, Date.now())
  await postToChannel(`direct:${a.userId}`, getName(), toA, getRetentionMs())
  await postToChannel(`direct:${b.userId}`, getName(), toB, getRetentionMs())
}

async function acceptIntro(iid) {
  const intro = app.intros.get(iid)
  if (!intro) return goHome()
  const contact = addContact({
    userId: intro.who,
    name: intro.name,
    pairSecret: intro.secret,
    via: intro.from,
  })
  dismissIntro(iid)
  await connect(contact)
  openChat(contact)
}

async function scanInvites() {
  const skip = dismissed()
  for (const contact of listContacts()) {
    for (const p of seenFor(`direct:${contact.userId}`).values()) {
      if (p.kind !== 'invite' || p.userId !== contact.userId) continue
      try {
        const parsed = parseWelcome(p.body, { hostUserId: contact.userId, myUserId: app.me.userId })
        const { id } = await groupKeys(parsed.secret)
        if (getGroup(id) || skip.has(id) || app.invites.has(id)) continue
        app.invites.set(id, {
          from: contact.userId,
          fromName: contact.name,
          group: { id, ...parsed },
        })
      } catch {
        // malformed invite: ignore
      }
    }
  }
}

async function inviteToGroup(gid, contact) {
  const group = getGroup(gid)
  if (!group || group.members.includes(contact.userId)) return
  if (circleOf(gid).sealed || group.endedAt) throw new Error('Sealed')
  if (group.members.length >= MAX_MEMBERS) throw new Error('Group full')
  const body = inviteFor(group, contact.userId)
  await postToChannel(
    `direct:${contact.userId}`,
    getName(),
    { id: randomBase64url(9), kind: 'invite', ts: Date.now(), body },
    getRetentionMs(),
  )
  // Close circle: they join only once everyone has met them — keep them pending; my slot
  // lists them as "met" (they're my contact), the others' apps confirm on their own.
  if (group.type === 'close') {
    const pending = [...new Set([...(group.pending ?? []), contact.userId])]
    const saved = saveGroup({ ...group, pending })
    return syncMembers(gid, saved)
  }
  // Vouch: list them as a member, so everyone else in the group recognises them.
  const saved = saveGroup({
    ...group,
    members: body.members,
    names: { ...group.names, [contact.userId]: contact.name },
  })
  syncMembers(gid, saved)
}

async function joinInvite(gid) {
  const invite = app.invites.get(gid)
  app.invites.delete(gid)
  if (!invite || getGroup(gid)) return openGroup(gid)
  // Close circle: I'm not a member until everyone has met me.
  const incoming =
    invite.group.type === 'close'
      ? { ...invite.group, members: invite.group.members.filter((id) => id !== app.me.userId) }
      : invite.group
  const group = saveGroup(incoming)
  await connectGroup(group)
  openGroup(group.id)
}

// Tapping a notification opens that conversation (called by the Android app).
function openConversation(channelId) {
  if (!app.me || typeof channelId !== 'string') return
  if (channelId.startsWith('direct:')) {
    const contact = getContact(channelId.slice(7))
    return contact ? openChat(contact) : goHome()
  }
  if (channelId.startsWith('group:')) return openGroup(channelId.slice(6))
}

// ---- Embers: friends you haven't talked to in a while ----------------------------------------
// Nobody is ever dropped. Quiet friends (~3 months) fold into "Embers" on home, and instead of a
// connection all day the app checks in with them every 6 h for 5 min (envelopes carried by
// friends cover the gaps). Opening their chat relights them; a message either way brings them back.
const EMBER_AFTER_MS = 90 * 24 * 60 * 60 * 1000
const EMBER_CHECK_EVERY_MS = 6 * 60 * 60 * 1000
const EMBER_STAY_MS = 5 * 60 * 1000

function lastTalked(contact) {
  return getActivity()[contact.userId] ?? Math.max(contact.addedAt, app.startedAt ?? Date.now())
}
const isEmber = (contact) => Date.now() - lastTalked(contact) > EMBER_AFTER_MS

// Join a quiet friend's room (for `stayMs`, or for good with Infinity).
function relight(channel, stayMs = Infinity) {
  clearTimeout(channel.emberTimer)
  if (!channel.joined) {
    joinChannel(channel, channel.handlers)
    channel.joined = true
    channel.reseed()
  }
  if (stayMs !== Infinity) {
    channel.emberTimer = setTimeout(() => {
      const contact = getContact(channel.id.slice(7))
      if (!contact || !isEmber(contact) || app.openChannel === channel.id) return
      leaveChannel(channel.id).catch(() => {})
      channel.joined = false
    }, stayMs)
  }
}

function checkInWithEmbers() {
  for (const channel of app.channels.values()) {
    const contact = channel.type === 'direct' ? getContact(channel.id.slice(7)) : null
    if (contact && isEmber(contact)) relight(channel, EMBER_STAY_MS)
  }
}

async function connect(contact) {
  app.wordsById.set(contact.userId, await fingerprint(contact.userId))
  const channel = await directChannel(app.me.userId, contact)
  channel.handlers = channelHandlers(channel.id)
  channel.reseed = () => {
    const mine = ownForReseed([...seenFor(channel.id).values()], app.me.userId)
    acked.delete(channel.id) // a fresh room starts with our slot empty: say 'got' again
    seedOwnSlot(channel.id, getName(), mine, getRetentionMs())
      .catch(() => {})
      .then(() => acknowledge(channel.id))
      .then(() => shareFace(channel.id))
  }
  app.channels.set(channel.id, channel)
  if (isEmber(contact)) return relight(channel, EMBER_STAY_MS) // a short check-in, not all day
  relight(channel)
}

// Is anyone else in this room right now? (1:1: the friend; group: any member.)
const anyoneHere = (channelId) =>
  channelId.startsWith('group:') ? onlineMembers(channelId).length > 0 : isOnline(channelId)

// Android drops WebRTC in the background. When we come back, give rooms 5 s to recover on
// their own, then leave and rejoin any that still have no friend in them.
function rejoinIfQuiet() {
  if (document.visibilityState !== 'visible') return
  setTimeout(async () => {
    await ensureTurn() // refresh credentials if they're getting old
    for (const channel of app.channels.values()) {
      if (channel.joined === false || anyoneHere(channel.id)) continue // embers between check-ins
      leaveChannel(channel.id).then(() => {
        joinChannel(channel, channel.handlers)
        channel.reseed() // a fresh room starts with our slot empty
      })
    }
  }, REJOIN_AFTER_MS)
}

// Last message with a friend (shown under their name on the home screen). Unread = the last
// message is theirs and newer than when we last had the chat open. No notifications, ever.
function preview(channelId, marks) {
  const last = chatView(channelId).at(-1)
  if (!last) return { preview: '', unread: false }
  const mine = last.userId === app.me.userId
  // Calm previews: a link shows as its site name, not a long address.
  const text = last.text
    .replace(/https?:\/\/(?:www\.)?([^/\s?#]+)\S*/g, (_, host) => `${host}…`)
    .replace(/\s+/g, ' ')
  return {
    ts: last.ts,
    preview: `${mine ? 'You: ' : ''}${text.length > 60 ? `${text.slice(0, 60)}…` : text}`,
    unread: !mine && last.ts > (marks[channelId] ?? 0),
  }
}

function goHome() {
  show((root) => {
    app.refresh = goHome
    const marks = getReadMarks()
    app.openChannel = null
    const contacts = listContacts().map((c) => ({
      ...c,
      ember: isEmber(c),
      ...preview(`direct:${c.userId}`, marks),
    }))
    const groups = listGroups().map((g) => ({
      id: g.id,
      name: g.name,
      members: g.members.length,
      ...groupPreview(g, marks),
    }))
    renderHome(root, {
      contacts,
      groups,
      invites: [...app.invites.entries()].map(([id, inv]) => ({
        id,
        groupName: inv.group.name,
        fromName: inv.fromName,
      })),
      update: app.update,
      onUpdate: openUpdate,
      onLaterUpdate: () => ((app.update = false), goHome()),
      intros: [...app.intros.entries()].map(([iid, i]) => ({
        iid,
        fromName: i.fromName,
        name: i.name,
      })),
      onMeet: (iid) => acceptIntro(iid).catch(() => goHome()),
      onDismissIntro: (iid) => (dismissIntro(iid), goHome()),
      onJoinInvite: (id) => joinInvite(id).catch(() => goHome()),
      onDismissInvite: (id) => (dismissInvite(id), goHome()),
      onStartGroup: () =>
        show((r) =>
          renderStartGroup(r, {
            friends: listContacts().map((c) => ({ userId: c.userId, name: c.name })),
            onCreate: (name, invitees, ceremony, type) =>
              createGroup(name, invitees, ceremony, type).catch(() => goHome()),
            onBack: goHome,
          }),
        ),
      onGiveApp: canShareApp() ? openGiveApp : null,
      onOpenGroup: openGroup,
      onSearch: () => openSearch(),
      onNew: newFromHome,
      canPoll: listGroups().some((g) => !g.endedAt),
      ...homeTabs(groups),
      onAdd: () =>
        show((r) =>
          renderInvite(r, { me: app.me, myName: getName(), onSaved: paired, onBack: goHome }),
        ),
      onScan: () =>
        show((r) =>
          renderScan(r, {
            onCode: routeCode,
            onBack: goHome,
          }),
        ),
      onSettings: openSettings,
      onOpen: openChat,
    })
  }, 'home')
}

let canBackground = false // can Campfire run when closed? (Android app 0.7.0+)

async function openSettings() {
  canBackground = (await holdFlame()) !== null
  const blocked = await Promise.all(
    listBlocked().map(async (userId) => ({ userId, words: await fingerprint(userId) })),
  )
  show((root) =>
    renderSettings(root, {
      name: getName(),
      words: app.words,
      blocked,
      version: VERSION,
      retentionDays: getRetentionDays(),
      relay: agreedToRelay(),
      background: canBackground,
      onRelay: chooseRelay,
      canStore: Boolean(app.vault),
      onRetention: (days) => {
        setRetentionDays(days)
        applyRetention()
      },
      onForgetAll: forgetAllMessages,
      face: getFace(),
      onFace: () =>
        show((r) =>
          renderFace(r, {
            name: getName(),
            face: getFace(),
            onSave: changeFace,
            onClear: () => changeFace({ emoji: '', color: 0 }),
            onBack: openSettings,
          }),
        ),
      onChangeName: () =>
        show((r) => renderWelcome(r, { initialName: getName(), onDone: openSettings })),
      onUnblock: (userId) => (unblock(userId), openSettings()),
      onNet: () => show((r) => renderNetPanel(r, { onBack: openSettings })),
      onBack: goHome,
    }),
  )
}

function openFriend(contact) {
  show((root) =>
    renderFriend(root, {
      friend: contact,
      introducedBy: contact.via ? (getContact(contact.via)?.name ?? 'a friend') : null,
      // Only friends met in person can be introduced, to other friends met in person.
      introduceTo: metInPerson(contact)
        ? listContacts().filter((c) => metInPerson(c) && c.userId !== contact.userId)
        : [],
      onIntroduce: (other) => introduce(contact, other),
      // Just met in person: maybe a friend's new phone after they lost theirs.
      newPhoneOf:
        metInPerson(contact) && !contact.movedFrom && Date.now() - contact.addedAt < NEW_PHONE_MS
          ? listContacts().filter((c) => c.userId !== contact.userId)
          : [],
      onNewPhone: (old) =>
        takeOverFriend(old.userId, contact)
          .then(() => openChat(getContact(contact.userId)))
          .catch(() => goHome()),
      myWords: app.words,
      theirWords: app.wordsById.get(contact.userId) ?? '',
      onRename: (name) => {
        renameContact(contact.userId, name)
        openChat(getContact(contact.userId))
      },
      onRemove: () => forget(contact),
      onBack: () => openChat(contact),
    }),
  )
}

// Forget every message on this device, and stop carrying our own in our slots. Friends keep
// their own copies on their devices (we can't reach in there, by design).
async function forgetAllMessages() {
  setForgetCutoff('*', Date.now())
  const mine = app.seen.get(SELF) // "Just me" isn't messages: it stays
  app.seen.clear()
  if (mine) app.seen.set(SELF, mine)
  for (const st of app.groups.values()) {
    st.votes.clear()
    st.voteMeta.clear()
  }
  await Promise.all([app.vault?.forgetAll().catch(() => {}), clearOwnSlots()])
}

// Remove = delete the contact + its secret, leave its room, drop the conversation, block.
async function forget(contact) {
  const channelId = `direct:${contact.userId}`
  removeContact(contact.userId)
  app.vault?.forgetChannel(channelId).catch(() => {})
  app.channels.delete(channelId)
  app.seen.delete(channelId)
  app.wordsById.delete(contact.userId)
  forgetReadMark(channelId)
  await leaveChannel(channelId)
  goHome()
}

function openChat(contact) {
  const channelId = `direct:${contact.userId}`
  app.openChannel = channelId
  const channel = app.channels.get(channelId)
  if (channel && !channel.joined) relight(channel, EMBER_STAY_MS) // relight a quiet friend
  clearNotifications(channelId)
  show((root) => {
    app.refresh = renderChat(root, {
      me: { userId: app.me.userId },
      friend: { name: contact.name, userId: contact.userId },
      getTimeline: () => {
        const items = asMine(chatView(channelId))
        if (items.length) markRead(channelId, items.at(-1).ts) // on screen = read
        return items
      },
      getDelivered: () => getDelivered(channelId),
      getHeld: () => isHeld(channelId),
      moved: contact.notice ?? '', // 'moved' | 'repaired' | ''
      onMovedSeen: () => {
        clearMoved(contact.userId)
        openChat(getContact(contact.userId) ?? contact)
      },
      ...chatActions(channelId),
      getPlans: () => upcoming(plansIn(channelId), Date.now()),
      onOpenPlan: (key) => openPlan(channelId, key, () => openChat(contact)),
      onNewPlan: (kind) => newPlan(channelId, () => openChat(contact), kind),
      getLists: () => listsIn(channelId),
      getFinds: () => findsIn(channelId),
      onOpenFind: (key) => openFind(channelId, key, () => openChat(contact)),
      getChips: () => chipsIn(channelId),
      onOpenChip: (key) => openChip(channelId, key, () => openChat(contact)),
      onOpenList: (key) => openList(channelId, key, () => openChat(contact)),
      onNewList: (asList) => openListForm(channelId, () => openChat(contact), null, asList),
      onInfo: () => openFriend(contact),
      onBack: goHome,
    })
  })
}

// Give Campfire to a friend who doesn't have it: the app itself, phone to phone.
function openGiveApp() {
  show((root) => renderGiveApp(root, { onShare: shareApp, onBack: goHome }))
}

function openJoining(code) {
  show((root) =>
    renderJoining(root, { me: app.me, myName: getName(), code, onSaved: paired, onBack: goHome }),
  )
}

async function paired(contact) {
  await connect(contact)
  // A new 1:1 pairing may complete a close circle: let my circles say I've met them now.
  for (const g of listGroups()) if (g.type === 'close') writeGroupSlot(g.id).catch(() => {})
  goHome()
  // A friend I already have, by name: maybe they lost their phone (docs/MOVING_PHONES.md).
  const same = maybeNewPhone(contact)
  if (same.length) askNewPhone(contact, same)
}

// "Is this Sam's new phone?" Yes: the chat with Sam goes on, on this phone of theirs.
function askNewPhone(contact, candidates) {
  const one = candidates.length === 1
  sheet(
    candidates.map((old) => ({
      text: `Yes, this is ${old.name}’s new phone`,
      hint: 'They lost the old one. Your chat goes on here; the old phone is left out.',
      onclick: () =>
        takeOverFriend(old.userId, getContact(contact.userId) ?? contact)
          .then(() => openChat(getContact(contact.userId)))
          .catch(() => goHome()),
    })),
    {
      title: one ? `Is this ${candidates[0].name}’s new phone?` : 'Is this a friend’s new phone?',
      cancel: one ? `No, a different ${contact.name}` : 'No, someone else',
    },
  )
}

// ---- Close circles -------------------------------------------------------------------------

// Close circle evidence: each person's "who I've met" list — remembered from their slots (so
// an offline member doesn't change the answer), live slots on top, and my own list as of now.
function metEvidence(gid) {
  const group = getGroup(gid)
  const st = gstate(gid)
  const met = new Map(
    Object.entries(group.met ?? {}).filter(
      ([id, list]) => USER_ID_RE.test(id) && Array.isArray(list) && list.length <= MAX_MEMBERS + 1,
    ),
  )
  for (const [id, s] of st.slots) if (Array.isArray(s.admitted)) met.set(id, s.admitted)
  met.set(app.me.userId, metInCircle(gid))
  // Members who moved to a new phone count under their new id (old slots are ignored).
  const moved = group.moved ?? {}
  if (!Object.keys(moved).length) return met
  const norm = (id) => moved[id] ?? id
  const out = new Map()
  for (const [id, list] of met) {
    if (moved[id] && met.has(moved[id])) continue
    out.set(norm(id), [...new Set(list.map(norm))])
  }
  return out
}

// Who my slot says I've met in a close circle: everyone involved that I'm paired with 1:1.
function metInCircle(gid) {
  const group = getGroup(gid)
  const st = gstate(gid)
  const involved = new Set([group.createdBy, ...group.members, ...(group.pending ?? [])])
  for (const s of st.slots.values()) for (const id of s.admitted ?? []) involved.add(id)
  return [...involved].filter((id) => id === app.me.userId || (getContact(id) && !isBlocked(id)))
}

// For the group screen: am I still waiting to join, and who else is waiting (and for whom).
function closeCircleInfo(gid) {
  const group = getGroup(gid)
  const st = gstate(gid)
  const met = metEvidence(gid)
  const nameOf = (id) =>
    id === app.me.userId
      ? 'you'
      : (getContact(id)?.name ?? group.names[id] ?? st.slots.get(id)?.name ?? 'someone')
  const members = group.members
  const candidates = new Set(group.pending ?? [])
  for (const list of met.values()) for (const id of list) candidates.add(id)
  candidates.add(app.me.userId)
  const waiting = [...candidates]
    .filter((c) => !members.includes(c))
    .map((c) => ({
      id: c,
      me: c === app.me.userId,
      name: nameOf(c),
      opened: met.has(c), // their app has joined the circle's room at least once
      needs: notYetMet(c, members, met).map(nameOf),
    }))
  return { meWaiting: !members.includes(app.me.userId), waiting }
}

// ---- Groups (spec v3 D4) -------------------------------------------------------------------

const gchan = (gid) => `group:${gid}`

function gstate(gid) {
  if (!app.groups.has(gid)) {
    // votes: userId -> {topicKey: ±1} (for scores); voteMeta: userId -> {votes, vt, vsig}
    app.groups.set(gid, { slots: new Map(), votes: new Map(), voteMeta: new Map() })
  }
  return app.groups.get(gid)
}

const nameIn = (group) => (userId) =>
  userId === app.me.userId ? 'You' : (group?.names[userId] ?? 'Someone')

async function connectGroup(group) {
  const channel = await groupChannel(group)
  channel.handlers = {
    onPresence: (here, userId) => {
      if (here && userId) offerInventory(group.id, userId)
      if (here && userId) pollNet?.onJoin(group.id, userId).catch(() => {})
      if (here && userId) offerEnvelopes(channel.id, userId)
      app.refresh()
    },
    onFeed: (userId, slot) => groupFeed(group.id, userId, slot),
    onCarryHave: (userId, inv) => answerInventory(group.id, userId, inv),
    onCarryGive: (userId, give) => receiveCarried(group.id, userId, give).catch(() => {}),
    onVaultShare: (userId, data) => receiveVaultShare(group.id, userId, data).catch(() => {}),
    onVaultGive: (userId, data) => receiveVaultGive(group.id, userId, data).catch(() => {}),
    onBallotFwd: (userId, data) => pollNet?.onFwd(group.id, userId, data).catch(() => {}),
    onBallotHold: (userId, data) => pollNet?.onHold(group.id, userId, data).catch(() => {}),
    onBallotPub: (userId, data) => pollNet?.onPub(group.id, userId, data).catch(() => {}),
    onEnvHave: (userId, ids) => relayPool.onHave(channel.id, userId, ids),
    onEnvSync: (userId, ids) => relayPool.onSync(channel.id, userId, ids),
    onEnvGive: (userId, envs) => relayPool.onGive(userId, envs).catch(() => {}),
    onEnvPass: (userId, list) => relayPool.onPass(userId, list).catch(() => {}),
  }
  channel.reseed = () => seedGroupSlot(group.id)
  app.channels.set(channel.id, channel)
  // Groups only over friend links and private links, never the shared group room.
  if (!viaFriendsOnly()) joinChannel(channel, channel.handlers)
  else channel.joined = false
  channel.reseed()
  connectLinks(group.id).catch(() => {})
}

// ---- Groups over friend links (CAMPFIRE_V1.md 8b, the network plan) ------------------------------
// Every group I share with a friend also travels over our 1:1 link: my group record (the same
// "slot" the group room carries) and everything carried (signed posts and votes, ballots, vault
// pieces). My phone checks what arrives exactly as if it came from the group room. Next step:
// no group room at all, so only people I've met in person ever see my address.
// The default since 2026-12-05: nobody in a group gets a line to your phone unless you met them
// (or they're a friend), and a group's secret alone (it's in your backup) opens nothing anyone
// uses. Preview builds can set the key to '0' to test the old shared room.
const FRIENDS_ONLY_KEY = 'campfire.groups-via-friends.v1'
const viaFriendsOnly = () => isRealApp() || read(FRIENDS_ONLY_KEY) !== '0'

// My friends in a group (the people my phone may talk to directly about it).
function friendsIn(gid) {
  const group = getGroup(gid)
  if (!group || linksOnly()) return []
  return listContacts()
    .map((c) => c.userId)
    .filter((id) => group.members.includes(id))
}

// Can I reach this member about this group directly: our 1:1 room or our private link?
const reachable = (gid, id) => isOnline(`direct:${id}`) || isOnline(linkOf(gid, id))

// Members I can reach right now: in the group room, or over a friend link.
function groupOnline(gid) {
  const here = new Set(onlineMembers(gchan(gid)))
  for (const id of [...friendsIn(gid), ...linkPeers(gid)]) if (reachable(gid, id)) here.add(id)
  return [...here]
}

// Group traffic to one member: the group room if they're in it, else our friend link.
async function groupSend(gid, kind, userId, data) {
  if (onlineMembers(gchan(gid)).includes(userId)) return sendCarry(gchan(gid), kind, userId, data)
  return sendToFriend(userId, 'act', { gid, kind, data }, [linkOf(gid, userId)], !linksOnly())
}

// A friend arrived: for every group we share, hand over my record and ask what they lack.
function shareGroupsWith(friendId) {
  for (const g of listGroups()) {
    if (linksOnly() && !linkPeers(g.id).includes(friendId)) continue
    if (g.endedAt || !g.members.includes(friendId) || !g.members.includes(app.me.userId)) continue
    const slot = app.mySlots.get(g.id) ?? ownSlot(gchan(g.id))
    if (slot)
      sendToFriend(
        friendId,
        'slot',
        { gid: g.id, slot },
        [linkOf(g.id, friendId)],
        !linksOnly(),
      ).catch(() => {})
    offerInventory(g.id, friendId)
    // Ballots I relay for them, and closed polls' results, go over this link too.
    pollNet?.onJoin(g.id, friendId).catch(() => {})
  }
}

// My record changed: tell friends in that group who are here.
const slotPushTimers = new Map()
function pushSlotToFriends(gid) {
  clearTimeout(slotPushTimers.get(gid))
  slotPushTimers.set(
    gid,
    setTimeout(() => {
      const slot = app.mySlots.get(gid)
      if (!slot) return
      for (const id of new Set([...friendsIn(gid), ...linkPeers(gid)])) {
        if (reachable(gid, id))
          sendToFriend(id, 'slot', { gid, slot }, [linkOf(gid, id)], !linksOnly()).catch(() => {})
      }
    }, 1500),
  )
}

// A friend's record for a group we're both in: checked like any group record.
function receiveFriendSlot(friendId, data) {
  const gid = data?.gid
  const group = typeof gid === 'string' ? getGroup(gid) : null
  if (!group || group.endedAt || !group.members.includes(app.me.userId)) return
  const now = Date.now()
  if (!validateGroupSlot(data.slot, now)) return
  groupFeed(gid, friendId, cleanGroupSlot(data.slot, now))
}

// Members I met in person in a group (and aren't 1:1 friends with): the ceremony I hosted or
// joined, plus later arrivals at that ceremony as its host listed them (signed, around the
// time I was there). Only these get a direct link to my phone.
const PRESENT_WINDOW_MS = 12 * 60 * 60 * 1000
const LINKS_ONLY_KEY = 'campfire.links-only.v1' // test switch: ignore 1:1 rooms for group traffic
const linksOnly = () => read(LINKS_ONLY_KEY) === '1'
function linkPeers(gid) {
  const g = getGroup(gid)
  if (!g) return []
  const me = app.me.userId
  const met = new Set(g.inPerson ?? [])
  if (g.joinedVia) {
    for (const p of seenFor(gchan(gid)).values()) {
      if (p.kind !== 'present' || p.userId !== g.joinedVia.host) continue
      if (!validKindBody('present', p.body) || !p.body.ids.includes(me)) continue
      if (Math.abs(p.ts - g.joinedVia.at) > PRESENT_WINDOW_MS) continue
      for (const id of p.body.ids) met.add(id)
    }
  }
  const friends =
    read(LINKS_ONLY_KEY) === '1' ? new Set() : new Set(listContacts().map((c) => c.userId))
  return [...met].filter((id) => id !== me && g.members.includes(id) && !friends.has(id))
}

const linkOf = (gid, id) => `link:${gid}:${id}`

// Open a private link with each member I met in person (only when groups go over friend links).
const linking = new Set()
async function connectLinks(gid) {
  if (!viaFriendsOnly() || linking.has(gid)) return
  linking.add(gid)
  try {
    const group = getGroup(gid)
    // Keys from members' signed posts, else the ones swapped in person at the ceremony.
    const keys = new Map([
      ...Object.entries(group?.bkeys ?? {}),
      ...ballotKeys([...seenFor(gchan(gid)).values()], group?.members ?? []),
    ])
    const peers = linkPeers(gid).filter((id) => keys.has(id) && !app.channels.has(linkOf(gid, id)))
    if (!peers.length) return
    const { secret } = await myBallotKey()
    for (const peer of peers) {
      const channel = await linkChannel(
        gid,
        app.me.userId,
        peer,
        linkSecret(secret, keys.get(peer)),
      )
      channel.handlers = {
        onPresence: (here) => {
          if (here) shareGroupsWith(peer)
          app.refresh()
        },
        onFeed: () => {}, // links carry group traffic only
        onGroupSlot: (userId, data) => receiveFriendSlot(userId, data),
        onGroupAct: (userId, data) => receiveFriendAct(userId, data),
      }
      channel.reseed = () => {}
      app.channels.set(channel.id, channel)
      joinChannel(channel, channel.handlers)
    }
  } finally {
    linking.delete(gid)
  }
}

// Group traffic a friend carried to me: the same handlers as the group room's.
function receiveFriendAct(friendId, data) {
  const gid = data?.gid
  if (typeof gid !== 'string' || !getGroup(gid)) return
  const acts = {
    have: () => answerInventory(gid, friendId, data.data),
    give: () => receiveCarried(gid, friendId, data.data).catch(() => {}),
    vshare: () => receiveVaultShare(gid, friendId, data.data).catch(() => {}),
    vgive: () => receiveVaultGive(gid, friendId, data.data).catch(() => {}),
    bfwd: () => pollNet?.onFwd(gid, friendId, data.data).catch(() => {}),
    bhold: () => pollNet?.onHold(gid, friendId, data.data).catch(() => {}),
    bpub: () => pollNet?.onPub(gid, friendId, data.data).catch(() => {}),
  }
  acts[data.kind]?.()
}

// Our slot = our stored topics/comments (signed) + our votes (signed) + everyone we know is a
// member and their post keys (so new members and carried posts are recognised even when the
// host or author is offline). Writes are queued per group: signing is async.
const slotQueue = new Map()
function writeGroupSlot(gid, change = (slot) => slot) {
  const run = async () => {
    const group = getGroup(gid)
    if (!group) return
    const channelId = gchan(gid)
    const me = app.me.userId
    const prev = ownSlot(channelId) ?? app.mySlots.get(gid)
    const base = { ...emptyGroupSlot(getName()), ...(prev ?? {}), v: 2 }
    const live = new Set(groupTopics(gid).map((t) => t.key))
    const next = fitGroupSlot(
      change({
        ...base,
        name: getName(),
        admitted: group.type === 'close' ? metInCircle(gid) : group.members,
        keys: { ...group.keys, [me]: app.postKey.pub },
      }),
      Date.now(),
      getRetentionMs(),
      live,
    )
    next.posts = await Promise.all(
      next.posts.map(async (p) =>
        p.sig // every group post is signed (rule C2: new kinds use the generic form)
          ? p
          : { ...p, sig: await sign(app.postKey.privateKey, postBytes(gid, me, p)) },
      ),
    )
    if (!next.vsig || JSON.stringify(next.votes) !== JSON.stringify(base.votes)) {
      next.vt = Date.now()
      next.vsig = await sign(app.postKey.privateKey, votesBytes(gid, me, next.vt, next.votes))
    }
    app.mySlots.set(gid, next)
    await setOwnSlot(channelId, next)
    // Not in the group room: take in my own posts here (the room would have echoed them).
    if (!inRoom(channelId)) groupFeed(gid, me, cleanGroupSlot(next, Date.now()))
    pushSlotToFriends(gid)
  }
  const p = (slotQueue.get(gid) ?? Promise.resolve()).then(run)
  slotQueue.set(
    gid,
    p.catch(() => {}),
  )
  return p
}

function seedGroupSlot(gid) {
  const channelId = gchan(gid)
  const newestSingle = new Map()
  for (const p of seenFor(channelId).values()) {
    const id = singleId(p)
    if (p.userId !== app.me.userId || !id) continue
    if (!newestSingle.has(id) || p.ts > newestSingle.get(id).ts) newestSingle.set(id, p)
  }
  const mine = [...seenFor(channelId).values()]
    .filter(
      (p) => p.userId === app.me.userId && (!singleId(p) || newestSingle.get(singleId(p)) === p),
    )
    .map(({ id, kind, ts, body, sig }) =>
      sig ? { id, kind, ts, body, sig } : { id, kind, ts, body },
    )
  const myVotes = gstate(gid).votes.get(app.me.userId) ?? {}
  writeGroupSlot(gid, (slot) => {
    const posts = [...slot.posts]
    for (const p of mine) if (!posts.some((q) => q.id === p.id)) posts.push(p)
    return { ...slot, votes: { ...myVotes, ...slot.votes }, posts }
  })
    .then(() => shareFace(channelId))
    .then(() => shareBallotKey(gid))
    .then(() => publishPostKey(gid))
    .then(() => shareName(gid))
    .catch(() => {})
}

// My name as a signed post in the group (for members who only hear from me through friends).
async function shareName(gid) {
  const channelId = gchan(gid)
  if (myLatest(channelId, 'iam')?.body.name === getName()) return
  await putSingleIn(channelId, makeIam(getName(), Date.now()))
}

// ---- Plans ("Let's meet", CAMPFIRE_V1.md 5.4 `event`) ----------------------------------------

const isGroupChannel = (channelId) => channelId.startsWith('group:')
// A surprise space inside a group: "surprise:<gid>:<for>.<kid>" (decrypted posts live here).
const isSurpriseChannel = (channelId) => channelId.startsWith('surprise:')
const groupOf = (channelId) =>
  isGroupChannel(channelId)
    ? channelId.slice(6)
    : isSurpriseChannel(channelId)
      ? channelId.split(':')[1]
      : null
// Whose posts count here: a group's (or its surprise space's) members; anyone in a 1:1.
const membersOf = (channelId) => {
  const gid = groupOf(channelId)
  return gid ? (getGroup(gid)?.members ?? []) : null
}

function plansIn(channelId) {
  const members = membersOf(channelId)
  return plans([...seenFor(channelId).values()], { me: app.me.userId, members })
}

// "Just me": plans, notes and lists only for you. Stored encrypted on this phone, never sent.
const SELF = 'self:me'
const isSelf = (channelId) => channelId === SELF
async function keepForMe(post, replaces = null) {
  const seen = seenFor(SELF)
  const entry = { userId: app.me.userId, ...post }
  if (replaces) {
    for (const [key, p] of seen) {
      if (p.userId === app.me.userId && replaces(p)) {
        seen.delete(key)
        app.vault?.remove(SELF, p.userId, p.id).catch(() => {})
      }
    }
  }
  seen.set(`${entry.userId}:${entry.id}`, entry)
  await app.vault?.save(SELF, [entry]).catch(() => {})
  app.refresh()
}

// Post into a 1:1 chat or a group, whichever this is.
function postIn(channelId, post) {
  if (isSelf(channelId)) return keepForMe(post)
  if (isSurpriseChannel(channelId)) return postInSurprise(channelId, post)
  return isGroupChannel(channelId)
    ? postToGroup(channelId.slice(6), post)
    : postToChannel(channelId, getName(), post, getRetentionMs())
}

// Replace my one-per-person post of this kind (answers, reactions) in a chat or a group.
function putSingleIn(channelId, post) {
  if (isSelf(channelId)) return keepForMe(post, (p) => singleId(p) === singleId(post))
  if (isSurpriseChannel(channelId)) return postInSurprise(channelId, post, true)
  if (!isGroupChannel(channelId)) return setSingle(channelId, getName(), post, getRetentionMs())
  return writeGroupSlot(channelId.slice(6), (slot) => ({
    ...slot,
    posts: [...slot.posts.filter((p) => singleId(p) !== singleId(post)), post],
  }))
}

const planFields = (e) => ({
  title: e.title,
  start: e.start,
  end: e.end,
  allDay: e.allDay,
  tz: e.tz,
  place: e.place,
  link: e.link,
  note: e.note,
  cancelled: e.cancelled,
  every: e.every,
})

const nameInChannel = (channelId) => (userId) => {
  if (userId === app.me.userId) return getName()
  if (isSelf(channelId)) return getName()
  if (groupOf(channelId)) return nameIn(getGroup(groupOf(channelId)))(userId)
  return getContact(userId)?.name ?? 'Someone'
}

// Open a link in the phone's own app (maps, browser). The Android app hands anything that isn't
// Campfire's own address to the system.
function openOutside(url) {
  const a = el('a', { href: url, target: '_blank', rel: 'noopener noreferrer' })
  document.body.append(a)
  a.click()
  a.remove()
}

async function addToCalendar(e) {
  const description = [e.note, e.link].filter(Boolean).join('\n')
  const done = await addToCalendarNative({
    title: e.title,
    begin: e.start,
    end: eventEnd(e),
    allDay: Boolean(e.allDay),
    location: e.place ?? '',
    description,
    rrule: rrule(e),
  })
  if (done) return
  // Computers: a standard .ics file the calendar app opens.
  const url = URL.createObjectURL(new Blob([ics(e)], { type: 'text/calendar' }))
  const a = el('a', { href: url, download: 'campfire-plan.ics' })
  document.body.append(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}

function openPlan(channelId, key, back) {
  show((root) => {
    app.refresh = renderPlan(root, {
      me: app.me.userId,
      personal: isSelf(channelId),
      getPlan: () => {
        const e = plansIn(channelId).find((x) => x.key === key)
        return e && occurrence(e, Date.now()) // a repeating plan shows its next date
      },
      nameOf: nameInChannel(channelId),
      onAnswer: (k, answer) =>
        putSingleIn(
          channelId,
          makeRsvps(myLatest(channelId, 'rsvps')?.body.on, k, answer, Date.now()),
        ),
      onMap: (e) => {
        // The plan's own link (a venue, a map pin) gets the "Leaving Campfire" check first.
        if (e.link) return leavingCampfire(e.link)
        const url = mapUrl(e, { native: isAndroidApp() })
        if (url) openOutside(url)
      },
      onCalendar: (e) => addToCalendar(e).catch(() => {}),
      getBringList: () => listsIn(channelId).find((l) => l.key === key) ?? null,
      getMemories: () =>
        listsIn(channelId).find(
          (l) => l.key === `${key.slice(0, 23)}${memoriesId(key.slice(23))}`,
        ) ?? null,
      onMemories: () =>
        openList(
          channelId,
          `${key.slice(0, 23)}${memoriesId(key.slice(23))}`,
          () => openPlan(channelId, key, back),
          {
            linePrefix: `${new Date().getFullYear()}: `,
            placeholder: 'Add a memory from this year',
          },
        ),
      onBringList: () =>
        openBringList(channelId, key, () => openPlan(channelId, key, back)).catch(() => {}),
      onEdit: (e) => openPlanForm(channelId, () => openPlan(channelId, key, back), e),
      onCancel: (e) =>
        postIn(
          channelId,
          makeEvent({ ...planFields(e), cancelled: true }, Date.now(), e.eid),
        ).catch(() => {}),
      getFromFind: () => {
        const e = currentPlan(channelId, key)
        const f = e && findOfPlan(findsIn(channelId), e)
        const day = f?.opts.find((o) => o.at === f.chosen)
        if (!day) return []
        const answered = new Set([...e.answers.yes, ...e.answers.maybe, ...e.answers.no])
        return day.yes.filter((id) => !answered.has(id) && id !== app.me.userId)
      },
      getRides: () => {
        if (isSelf(channelId)) return null
        const e = currentPlan(channelId, key)
        if (!e) return null
        const posts = [...seenFor(channelId).values()]
        const r = ridesFor(posts, e, { me: app.me.userId, members: membersOf(channelId) })
        const driving = r.there.cars.map((c) => c.driver)
        const next = e.every ? upNext(e.answers.yes, lastDroveFor(posts, key), driving) : null
        return { ...r, next }
      },
      onRide: async (change) => {
        const e = currentPlan(channelId, key)
        if (!e) return
        const posts = [...seenFor(channelId).values()]
        const mine = ridesFor(posts, e, { me: app.me.userId }).mine
        await putSingleIn(channelId, makeRides(key, e.start, mine, change, Date.now()))
        app.refresh()
      },
      onBack: back,
    })
  })
}

// A plan as it stands now (a repeating one at its current or next date).
function currentPlan(channelId, key) {
  const e = plansIn(channelId).find((x) => x.key === key)
  return e && occurrence(e, Date.now())
}

// ---- Find a day (CAMPFIRE_V1.md 5.4 `fday` / `favail`) ---------------------------------------

function findsIn(channelId) {
  const members = membersOf(channelId)
  return findDays([...seenFor(channelId).values()], { me: app.me.userId, members })
}

function myAvailability(channelId, findRef) {
  let best = null
  for (const p of seenFor(channelId).values()) {
    if (p.userId !== app.me.userId || p.kind !== 'favail' || p.body?.find !== findRef) continue
    if (!best || p.ts > best.ts) best = p
  }
  return best
}

function openFind(channelId, key, back) {
  show((root) => {
    app.refresh = renderFind(root, {
      me: app.me.userId,
      getFind: () => findsIn(channelId).find((f) => f.key === key) ?? null,
      onOpenPlan: () => {
        const f = findsIn(channelId).find((x) => x.key === key)
        const e = f && planOfFind(plansIn(channelId), f)
        if (e) openPlan(channelId, e.key, () => openFind(channelId, key, back))
      },
      nameOf: nameInChannel(channelId),
      onAnswer: (at, answer) =>
        putSingleIn(
          channelId,
          makeAvailability(key, myAvailability(channelId, key)?.body.on, at, answer, Date.now()),
        ),
      // The organiser picks the day: it becomes a plan, and the question says what was decided.
      onChoose: async (at) => {
        const f = findsIn(channelId).find((x) => x.key === key)
        if (!f || f.author !== app.me.userId) return
        const now = Date.now()
        const plan = makeEvent({ title: f.title, start: at, allDay: f.allDay, tz: f.tz }, now)
        await postIn(channelId, plan)
        await postIn(
          channelId,
          makeFindDay(
            {
              title: f.title,
              opts: f.opts.map((o) => o.at),
              allDay: f.allDay,
              tz: f.tz,
              closed: true,
              chosen: at,
            },
            now,
            key.slice(23),
          ),
        )
        openPlan(channelId, `${app.me.userId}:${plan.body.eid}`, back)
      },
      onBack: back,
    })
  })
}

// ---- Chip in (CAMPFIRE_V1.md 5.4 `chip` / `pledge`) ------------------------------------------

function chipsIn(channelId) {
  const members = membersOf(channelId)
  return chipIns([...seenFor(channelId).values()], { me: app.me.userId, members })
}

function openChip(channelId, key, back) {
  show((root) => {
    app.refresh = renderChip(root, {
      me: app.me.userId,
      getChip: () => chipsIn(channelId).find((c) => c.key === key) ?? null,
      nameOf: nameInChannel(channelId),
      onPledge: (amount, paid) => putSingleIn(channelId, makePledge(key, amount, paid, Date.now())),
      onClose: (c) =>
        postIn(
          channelId,
          makeChipIn(
            { title: c.title, goal: c.goal, cur: c.cur, closed: true },
            Date.now(),
            key.slice(23),
          ),
        ),
      onBack: back,
    })
  })
}

// What's pinned to the top of a group (3 at most).
function pinsIn(gid) {
  return pins([...seenFor(gchan(gid)).values()], { members: getGroup(gid)?.members ?? [] })
}

// ---- Time capsules (capsule.js; CAMPFIRE_V1.md 5.4 `capsule` / `cpiece` / `mycapsule`) -----------

function capsulesIn(channelId) {
  return capsules([...seenFor(channelId).values()], { members: membersOf(channelId) })
}

// Text once open (async: combining pieces and decrypting), cached per capsule and pieces.
const capsuleTexts = new Map() // key -> { sig, text }
function capsuleText(channelId, c) {
  if (Date.now() < c.opens) return null
  if (c.kind === 'mycapsule') return c.text
  const sig = `${c.key}|${c.released.length}`
  const known = capsuleTexts.get(c.key)
  if (known?.sig === sig) return known.text
  capsuleTexts.set(c.key, { sig, text: known?.text ?? null })
  openCapsule(c.cid, c, c.released)
    .then((text) => {
      capsuleTexts.set(c.key, { sig, text })
      if (text) app.refresh()
    })
    .catch(() => {})
  return known?.text ?? null
}

// Seal a capsule: in Personal it just waits on this phone; elsewhere its key is split into a
// piece for each member (sealed for their ballot key), released by their phones after the date.
async function createCapsule(channelId, { title, text, opens }) {
  const cid = randomBase64url(9)
  if (isSelf(channelId)) {
    const body = { cid, title: title.trim(), opens, text: (text ?? '').trim() }
    if (!body.text) throw new Error('Empty')
    return keepForMe(makeMyCapsule(body, Date.now()))
  }
  const members = membersOf(channelId) ?? [app.me.userId, channelId.slice(7)]
  const gid = groupOf(channelId)
  const posts = [...seenFor(channelId).values()]
  if (gid) await shareBallotKey(gid)
  const keys = ballotKeys(posts, members)
  if (!keys.has(app.me.userId) && gid) keys.set(app.me.userId, (await myBallotKey()).pub)
  const holders = members.filter((id) => keys.has(id))
  if (holders.length > 30) throw new Error('Too many')
  const sealed = await sealCapsule(cid, text, holders.length)
  const sealedFor = {}
  for (const [i, id] of holders.entries()) {
    sealedFor[id] = await sealFor(keys.get(id), sealed.pieces[i])
  }
  await postIn(
    channelId,
    makeCapsule(
      {
        cid,
        title: title.trim(),
        opens,
        iv: sealed.iv,
        ct: sealed.ct,
        k: sealed.k,
        holders: sealedFor,
      },
      Date.now(),
    ),
  )
}

// After a capsule's date: release my piece (once).
async function tendCapsules(gid) {
  const channelId = gchan(gid)
  const now = Date.now()
  for (const c of capsulesIn(channelId)) {
    if (c.kind !== 'capsule' || now < c.opens || !c.holders[app.me.userId]) continue
    const mine = [...seenFor(channelId).values()].some(
      (p) => p.userId === app.me.userId && p.kind === 'cpiece' && p.body?.cap === c.key,
    )
    if (mine) continue
    const { secret } = await myBallotKey()
    const piece = await openSealed(secret, c.holders[app.me.userId]).catch(() => null)
    if (piece?.y) await putSingleIn(channelId, makeCapsulePiece(c.key, piece.x, piece.y, now))
  }
}

function openCapsuleForm(channelId, back) {
  show((root) =>
    renderCapsuleForm(root, {
      personal: isSelf(channelId),
      onSave: async (fields) => {
        await createCapsule(channelId, fields)
        back()
      },
      onBack: back,
    }),
  )
}

function openCapsuleScreen(channelId, key, back) {
  const gid = groupOf(channelId)
  if (gid) tendCapsules(gid).catch(() => {})
  show((root) => {
    app.refresh = renderCapsule(root, {
      me: app.me.userId,
      getCapsule: () => capsulesIn(channelId).find((c) => c.key === key) ?? null,
      getText: () => {
        const c = capsulesIn(channelId).find((x) => x.key === key)
        return c ? capsuleText(channelId, c) : null
      },
      nameOf: nameInChannel(channelId),
      onBack: back,
    })
  })
}

// ---- Draws (CAMPFIRE_V1.md 5.4 `draw` / `dcommit` / `dreveal` / `dnames`; draws.js) ----------

// Worked-out results (async: hashing, opening sealed matches), cached until the draw changes.
const drawResults = new Map() // key -> { sig, result?, waiting?, match? }

function drawsIn(gid) {
  const group = getGroup(gid)
  if (!group) return []
  return draws([...seenFor(gchan(gid)).values()], { members: group.members }).map((d) => {
    const sig = JSON.stringify(d, (k, v) => (v instanceof Map ? [...v] : v))
    const known = drawResults.get(d.key)
    if (!known || known.sig !== sig) {
      drawResults.set(d.key, { sig, ...(known ?? {}) })
      workOutDraw(gid, d, sig).catch(() => {})
    }
    // Until worked out: no result yet, and nobody known to be missing.
    return {
      result: null,
      waiting: [],
      match: null,
      ...d,
      ...drawResults.get(d.key),
      sig: undefined,
    }
  })
}

async function workOutDraw(gid, d, sig) {
  let out = {}
  if (d.kind === 'names') {
    const mine = d.sealed[app.me.userId]
    if (mine) {
      const { secret } = await myBallotKey()
      const match = await openSealed(secret, mine).catch(() => null)
      out = { match: match?.gives ? nameIn(getGroup(gid))(match.gives) : null }
    }
  } else if (d.phase !== 'open') {
    const taking = d.who.filter((id) => !d.skip.includes(id))
    const good = []
    const waiting = []
    for (const id of taking) {
      const r = d.reveals.get(id)
      if (r && (await revealMatches(r, d.commits.get(id)))) good.push([id, r])
      else waiting.push(id)
    }
    out = { waiting, result: waiting.length || !good.length ? null : await drawOrder(d.opts, good) }
  }
  if (drawResults.get(d.key)?.sig !== sig) return
  drawResults.set(d.key, { sig, ...out })
  app.refresh()
}

// My secret numbers for draws, kept encrypted on this phone until revealed.
let drawSecrets = null
const drawBusy = new Set()
async function tendDraws(gid) {
  drawSecrets ??= (await app.vault?.getShare('draw-secrets-v1').catch(() => null)) ?? {}
  const me = app.me.userId
  for (const d of drawsIn(gid)) {
    if (d.kind !== 'winner' || drawBusy.has(d.key)) continue
    drawBusy.add(d.key)
    try {
      // Taking part: a fingerprint as soon as this phone sees the draw.
      if (d.phase === 'open' && !d.commits.has(me)) {
        const { r, c } = await newCommit()
        drawSecrets = { ...drawSecrets, [d.key]: r }
        await app.vault?.saveShare('draw-secrets-v1', drawSecrets)
        await putSingleIn(gchan(gid), makeDrawCommit(d.key, c, Date.now()))
      }
      // Drawing: reveal my number, if I'm one of those taking part.
      if (d.phase !== 'open' && d.who.includes(me) && !d.reveals.has(me) && drawSecrets[d.key]) {
        await putSingleIn(gchan(gid), makeDrawReveal(d.key, drawSecrets[d.key], Date.now()))
      }
    } finally {
      drawBusy.delete(d.key)
    }
  }
}

function openDraw(gid, key, back) {
  tendDraws(gid).catch(() => {})
  show((root) => {
    app.refresh = renderDraw(root, {
      me: app.me.userId,
      getDraw: () => drawsIn(gid).find((d) => d.key === key) ?? null,
      nameOf: nameIn(getGroup(gid)),
      // Freeze who's taking part: everyone whose phone is ready now.
      onStart: (d) =>
        postIn(
          gchan(gid),
          makeDraw(
            {
              title: d.title,
              opts: d.opts,
              pick: d.pick,
              phase: 'reveal',
              who: [...d.commits.keys()],
            },
            Date.now(),
            key.slice(23),
          ),
        ).catch(() => {}),
      onFinish: (d) =>
        postIn(
          gchan(gid),
          makeDraw(
            {
              title: d.title,
              opts: d.opts,
              pick: d.pick,
              phase: 'done',
              who: d.who,
              skip: d.waiting,
            },
            Date.now(),
            key.slice(23),
          ),
        ).catch(() => {}),
      onBack: back,
    })
  })
}

function openDrawForm(gid, back) {
  const group = getGroup(gid)
  const keys = ballotKeys([...seenFor(gchan(gid)).values()], group.members)
  const nameOf = nameIn(group)
  const members = group.members.map((id) => ({
    userId: id,
    name: id === app.me.userId ? getName() : nameOf(id),
    canSeal: keys.has(id),
  }))
  show((root) =>
    renderDrawForm(root, {
      members,
      onWinner: async (fields) => {
        const post = makeDraw(fields, Date.now())
        await postIn(gchan(gid), post)
        openDraw(gid, `${app.me.userId}:${post.body.did}`, back)
      },
      // My phone makes the matches, seals each for its person, and keeps nothing.
      onNames: async ({ title, people, apart, note }) => {
        if (!title.trim()) throw new Error('Title needed')
        const matches = matchNames(people, apart)
        if (!matches) throw new Error('No match')
        const sealed = {}
        for (const [giver, receiver] of matches) {
          sealed[giver] = await sealFor(keys.get(giver), { gives: receiver })
        }
        const post = makeNamesDraw({ title, people, sealed, note }, Date.now())
        await postIn(gchan(gid), post)
        openDraw(gid, `${app.me.userId}:${post.body.did}`, back)
      },
      onBack: back,
    }),
  )
}

// ---- Surprise for… (surprise.js; CAMPFIRE_V1.md 5.4 `skeys` / `sealed` / `skey`) -------------

const spaceChannel = (gid, sp) => `surprise:${gid}:${sp.for}.${sp.kid}`
const spaceKeys = new Map() // `${gid}|${for}.${kid}` -> { kid, key } once opened
const openedSealed = new Map() // outer post key -> inner post | null

function spacesIn(gid) {
  const group = getGroup(gid)
  if (!group) return []
  return surpriseSpaces([...seenFor(gchan(gid)).values()], { members: group.members })
}

// The space's key, if this phone may have it: sealed for me, or published after the day.
async function spaceKey(gid, sp) {
  const id = `${gid}|${sp.for}.${sp.kid}`
  if (sp.revealed) return { kid: sp.kid, key: sp.revealed }
  if (spaceKeys.has(id)) return spaceKeys.get(id)
  const mine = sp.keys.get(app.me.userId)
  if (!mine) return null
  const { secret } = await myBallotKey()
  const opened = await openSealed(secret, mine).catch(() => null)
  if (!opened?.key) return null
  const k = { kid: sp.kid, key: opened.key }
  spaceKeys.set(id, k)
  return k
}

// Open every sealed post I can, into each space's own channel (so plans, notes and chip-ins
// there work exactly like anywhere else).
async function openSpaces(gid) {
  const posts = [...seenFor(gchan(gid)).values()]
  for (const sp of spacesIn(gid)) {
    const k = await spaceKey(gid, sp)
    if (!k) continue
    const channelId = spaceChannel(gid, sp)
    const seen = seenFor(channelId)
    let changed = false
    for (const p of posts) {
      if (p.kind !== 'sealed' || p.body.for !== sp.for || p.body.kid !== sp.kid) continue
      const outerKey = `${p.userId}:${p.id}`
      if (!openedSealed.has(outerKey))
        openedSealed.set(outerKey, await openInner(k, sp.for, p.body))
      const inner = openedSealed.get(outerKey)
      if (!inner) continue
      const key = `${p.userId}:${inner.id}`
      if (!seen.has(key)) {
        seen.set(key, { userId: p.userId, ...inner })
        changed = true
      }
    }
    // Replaced one-per-person posts (same tag) go: keep only what's still in the group.
    const live = new Set(
      posts
        .filter((p) => p.kind === 'sealed' && p.body.for === sp.for && p.body.kid === sp.kid)
        .map((p) => `${p.userId}:${openedSealed.get(`${p.userId}:${p.id}`)?.id}`),
    )
    for (const key of seen.keys()) if (!live.has(key)) (seen.delete(key), (changed = true))
    if (changed) app.refresh()
  }
}

// Post into a space: seal it, wrap it, post the wrapper in the group. One-per-person posts carry
// a tag only key holders can compute, so the newest replaces the last.
async function postInSurprise(channelId, post, single = false) {
  const gid = groupOf(channelId)
  const [forId, kid] = channelId.split(':')[2].split('.')
  const sp = spacesIn(gid).find((x) => x.for === forId && x.kid === kid)
  const k = sp && (await spaceKey(gid, sp))
  if (!k) throw new Error('No key')
  const sealed = await sealInner(k, forId, post)
  const tag = single ? await replaceTag(k, singleId(post)) : null
  const outer = makeSealed(forId, kid, sealed, tag, Date.now())
  // Show it here at once (the group echo confirms it a moment later).
  seenFor(channelId).set(`${app.me.userId}:${post.id}`, { userId: app.me.userId, ...post })
  await (single ? putSingleIn(gchan(gid), outer) : postToGroup(gid, outer))
}

// Start a space: a key sealed for everyone in the group except that person (who have a key to
// seal for: their phone has opened this group since secret ballots came in).
async function startSurprise(gid, forId, until) {
  const group = getGroup(gid)
  const keys = ballotKeys([...seenFor(gchan(gid)).values()], group.members)
  const others = group.members.filter((id) => id !== forId && keys.has(id))
  if (others.length > MAX_SURPRISE_MEMBERS) throw new Error('Too many')
  const space = newSurpriseKey()
  const sealedKeys = {}
  for (const id of others) sealedKeys[id] = await sealFor(keys.get(id), { key: space.key })
  await putSingleIn(
    gchan(gid),
    makeSurpriseKeys({ for: forId, kid: space.kid, until, keys: sealedKeys }, Date.now()),
  )
  spaceKeys.set(`${gid}|${forId}.${space.kid}`, space)
  return space
}

// Keep spaces going: share the key with members who joined later, and publish it after the day.
const surpriseBusy = new Set()
async function tendSurprises(gid) {
  if (surpriseBusy.has(gid)) return
  surpriseBusy.add(gid)
  try {
    await openSpaces(gid)
    const group = getGroup(gid)
    const keys = ballotKeys([...seenFor(gchan(gid)).values()], group?.members ?? [])
    for (const sp of spacesIn(gid)) {
      if (sp.for === app.me.userId) continue
      const k = await spaceKey(gid, sp)
      if (!k || sp.revealed) continue
      if (Date.now() > sp.until) {
        await putSingleIn(gchan(gid), makeSurpriseReveal(sp.for, sp.kid, k.key, Date.now()))
        continue
      }
      const missing = group.members.filter(
        (id) => id !== sp.for && keys.has(id) && !sp.keys.has(id),
      )
      if (!missing.length) continue
      const mine = {}
      for (const id of missing.slice(0, MAX_SURPRISE_MEMBERS)) {
        mine[id] = await sealFor(keys.get(id), { key: k.key })
      }
      await putSingleIn(
        gchan(gid),
        makeSurpriseKeys({ for: sp.for, kid: sp.kid, until: sp.until, keys: mine }, Date.now()),
      )
    }
  } finally {
    surpriseBusy.delete(gid)
  }
}

function openSurpriseForm(gid, back) {
  const group = getGroup(gid)
  const nameOf = nameIn(group)
  show((root) =>
    renderSurpriseForm(root, {
      people: group.members
        .filter((id) => id !== app.me.userId)
        .map((id) => ({ userId: id, name: nameOf(id) })),
      tooBig: group.members.length - 1 > MAX_SURPRISE_MEMBERS,
      onCreate: async ({ forId, until }) => {
        const space = await startSurprise(gid, forId, until)
        openSpace(gid, forId, space.kid, back)
      },
      onBack: back,
    }),
  )
}

function openSpace(gid, forId, kid, back) {
  const channelId = `surprise:${gid}:${forId}.${kid}`
  const here = () => openSpace(gid, forId, kid, back)
  tendSurprises(gid).catch(() => {})
  show((root) => {
    app.refresh = renderSpace(root, {
      me: app.me.userId,
      forName: nameIn(getGroup(gid))(forId),
      forMe: forId === app.me.userId,
      getSpace: () => spacesIn(gid).find((x) => x.for === forId && x.kid === kid) ?? null,
      getPlans: () => upcoming(plansIn(channelId), Date.now()),
      getLists: () => listsIn(channelId),
      getChips: () => chipsIn(channelId),
      onOpenPlan: (key) => openPlan(channelId, key, here),
      onOpenList: (key) => openList(channelId, key, here),
      onOpenChip: (key) => openChip(channelId, key, here),
      onNew: (kind) =>
        kind === 'note' || kind === 'list'
          ? openListForm(channelId, here, null, kind === 'list')
          : newPlan(channelId, here, kind),
      onBack: back,
    })
  })
}

// + on home's Plans / Notes / Polls: what first, then where (only places that fit).
const NEW_TITLES = {
  meet: "Let's meet",
  comeby: 'Come by',
  find: 'Find a day',
  special: 'Special day',
  note: 'Note',
  list: 'List',
  wish: 'Wish list',
  asks: 'Asks & offers',
  capsule: 'Time capsule',
  poll: 'Poll',
}
function newFromHome(what, kind = what) {
  const groupsOnly = ['wish', 'asks', 'poll'].includes(kind)
  const noPersonal = groupsOnly || ['comeby', 'find'].includes(kind)
  const places = [
    ...(noPersonal ? [] : [{ kind: 'personal', id: SELF, name: 'Personal' }]),
    ...listGroups()
      .filter((g) => !g.endedAt)
      .map((g) => ({ kind: 'group', id: gchan(g.id), name: g.name })),
    ...(groupsOnly
      ? []
      : listContacts().map((c) => ({
          kind: 'friend',
          id: `direct:${c.userId}`,
          name: c.name,
          userId: c.userId,
        }))),
  ]
  const back = goHome
  show((root) =>
    renderWhere(root, {
      title: NEW_TITLES[kind],
      me: { name: getName(), userId: app.me.userId },
      places,
      onBack: back,
      onPick: (p) => {
        if (kind === 'poll') return openPollForm(p.id.slice(6), back)
        if (kind === 'capsule') return openCapsuleForm(p.id, back)
        if (what === 'note') {
          return openListForm(p.id, back, null, kind === 'list', kind === 'wish', kind === 'asks')
        }
        return newPlan(p.id, back, kind === 'meet' ? undefined : kind)
      },
    }),
  )
}

// + → Come by / Let's meet / Find a day / Chip in / Special day.
function newPlan(channelId, back, kind) {
  if (kind === 'draw' && isGroupChannel(channelId)) return openDrawForm(channelId.slice(6), back)
  if (kind === 'surprise' && isGroupChannel(channelId))
    return openSurpriseForm(channelId.slice(6), back)
  if (kind === 'chip') {
    return show((root) =>
      renderChipForm(root, {
        onSave: async (fields) => {
          const post = makeChipIn(fields, Date.now())
          await postIn(channelId, post)
          openChip(channelId, `${app.me.userId}:${post.body.cid}`, back)
        },
        onBack: back,
      }),
    )
  }
  if (kind === 'find') {
    return show((root) =>
      renderFindForm(root, {
        onSave: async (fields) => {
          const post = makeFindDay(fields, Date.now())
          await postIn(channelId, post)
          openFind(channelId, `${app.me.userId}:${post.body.fid}`, back)
        },
        onBack: back,
      }),
    )
  }
  if (kind === 'comeby') {
    return show((root) =>
      renderComeByForm(root, {
        onSave: async (fields) => {
          const post = makeEvent(fields, Date.now())
          await postIn(channelId, post)
          openPlan(channelId, `${app.me.userId}:${post.body.eid}`, back)
        },
        onBack: back,
      }),
    )
  }
  openPlanForm(channelId, back, null, kind === 'special')
}

function openPlanForm(channelId, back, existing = null, special = false) {
  show((root) =>
    renderPlanForm(root, {
      initial: existing,
      special: special || isSpecialDay(existing),
      onSave: async (fields) => {
        const now = Date.now()
        const post = makeEvent(fields, now, existing?.eid)
        await postIn(channelId, post)
        // A new special day starts with its Memories note, so anyone can add to it.
        if (!existing && isSpecialDay(post.body)) {
          const title = `Memories: ${post.body.title}`.slice(0, 120)
          await postIn(
            channelId,
            makeList(title, now, memoriesId(post.body.eid), false, false, {
              stay: !channelId.startsWith('self:'),
            }),
          )
        }
        openPlan(channelId, `${app.me.userId}:${post.body.eid}`, back)
      },
      onBack: back,
    }),
  )
}

// ---- Notes, Text or List (CAMPFIRE_V1.md 5.4 `list` / `items` / `ntype` / `norder`) -------------------------------------

function listsIn(channelId) {
  const members = membersOf(channelId)
  return lists([...seenFor(channelId).values()], { members })
}

// My newest items post for one list (I keep one per list).
function myItems(channelId, listRef) {
  let best = null
  for (const p of seenFor(channelId).values()) {
    if (p.userId !== app.me.userId || p.kind !== 'items' || p.body?.list !== listRef) continue
    if (!best || p.ts > best.ts) best = p
  }
  return best
}

// My newest claims in one note.
function myClaims(channelId, listRef) {
  let best = null
  for (const p of seenFor(channelId).values()) {
    if (p.userId !== app.me.userId || p.kind !== 'claims' || p.body?.list !== listRef) continue
    if (!best || p.ts > best.ts) best = p
  }
  return best
}

// Wish lists (`ntype` wish): claims on someone's wish list live in a surprise space for them, so
// everyone else sees what's taken and they don't (until it's revealed).
function wishAware(channelId, key) {
  const base = listsIn(channelId).find((l) => l.key === key)
  const gid = isGroupChannel(channelId) ? groupOf(channelId) : null
  if (!base || base.type !== 'wish' || !gid) return base
  if (base.author === app.me.userId) {
    return { ...base, items: base.items.map((it) => ({ ...it, claimedBy: [] })) }
  }
  const hidden = spacesIn(gid)
    .filter((sp) => sp.for === base.author)
    .flatMap((sp) => [...seenFor(spaceChannel(gid, sp)).values()])
    .filter((p) => p.kind === 'claims' && p.body?.list === key)
  const posts = [...seenFor(channelId).values(), ...hidden]
  return lists(posts, { members: membersOf(channelId) }).find((l) => l.key === key) ?? base
}

async function claimLine(channelId, key, itemKey, take) {
  const l = listsIn(channelId).find((x) => x.key === key)
  const gid = isGroupChannel(channelId) ? groupOf(channelId) : null
  let where = channelId
  if (l?.type === 'wish' && gid && l.author !== app.me.userId) {
    // The owner's newest open space I can use; or start one, revealed in 60 days.
    let sp = null
    for (const x of spacesIn(gid)
      .filter((s) => s.for === l.author && !s.revealed)
      .reverse()) {
      if (await spaceKey(gid, x)) {
        sp = x
        break
      }
    }
    if (!sp) {
      const made = await startSurprise(gid, l.author, Date.now() + 60 * 86_400_000)
      sp = { for: l.author, kid: made.kid }
    }
    where = spaceChannel(gid, sp)
  }
  await putSingleIn(
    where,
    makeClaims(key, myClaims(where, key)?.body.on, itemKey, take, Date.now()),
  )
  app.refresh()
}

// A plan's "who's bringing what" list: the List its maker made with the plan's own id.
async function openBringList(channelId, planKey, back) {
  const existing = listsIn(channelId).find((l) => l.key === planKey)
  if (!existing) {
    const e = plansIn(channelId).find((x) => x.key === planKey)
    if (!e || e.author !== app.me.userId) return
    const now = Date.now()
    await postIn(
      channelId,
      makeList(`Bring: ${e.title}`.slice(0, 120), now, e.eid, false, false, {
        stay: !channelId.startsWith('self:'),
      }),
    )
    await putSingleIn(channelId, makeNoteType(planKey, 'list', now))
  }
  openList(channelId, planKey, back)
}

function openListForm(
  channelId,
  back,
  existing = null,
  asList = false,
  wish = false,
  asks = false,
  kept = false,
) {
  show((root) =>
    renderListForm(root, {
      initial: existing?.title ?? (asks ? 'Asks & offers' : ''),
      editing: Boolean(existing),
      asList,
      wish,
      asks,
      kept,
      onCreate: async (title) => {
        const lid = existing ? existing.key.slice(23) : undefined
        // A new shared note is kept alive by the people in it (2026-12-10); Personal needs none.
        const stay = existing ? existing.stay === true : !kept && !channelId.startsWith('self:')
        const post = makeList(title, Date.now(), lid, false, kept || existing?.kept === true, {
          w: existing?.w ?? null,
          stay,
        })
        await postIn(channelId, post)
        const key = `${app.me.userId}:${post.body.lid}`
        if (!existing && (kept || stay)) await startKeeping(channelId, key) // making it = agreeing
        if (!existing && (asList || wish || asks)) {
          const type = asks ? 'asks' : wish ? 'wish' : 'list'
          await putSingleIn(channelId, makeNoteType(key, type, Date.now()))
        }
        openList(channelId, key, back)
      },
      onBack: existing ? () => openList(channelId, existing.key, back) : back,
    }),
  )
}

function openList(channelId, key, back, { linePrefix = '', placeholder } = {}) {
  const isLibrary = () => {
    const l = listsIn(channelId).find((x) => x.key === key)
    return Boolean(l?.kept || l?.stay)
  }
  // One change at a time: each builds on my lines as saved by the one before (two quick adds
  // read at once would each miss the other's line).
  let queue = Promise.resolve()
  const change = (c) => {
    const run = queue.then(() => applyChange(c))
    queue = run.catch(() => {})
    return run
  }
  const applyChange = async (c) => {
    await putSingleIn(channelId, makeItems(key, myItems(channelId, key)?.body, c, Date.now()))
    tendShares(channelId, key)
    // A library: adding a line means agreeing to help keep it; removals are remembered.
    if (isLibrary() && (c.add !== undefined || c.fix || keeps(channelId, key)))
      await startKeeping(channelId, key)
  }
  show((root) => {
    app.refresh = renderList(root, {
      me: app.me.userId,
      getList: () => wishAware(channelId, key),
      nameOf: nameInChannel(channelId),
      linePrefix,
      placeholder,
      pin: isGroupChannel(channelId)
        ? {
            isPinned: () => pinsIn(groupOf(channelId)).some((p) => p.on === key),
            onPin: (pinned) => putSingleIn(channelId, makePin(key, 'note', pinned, Date.now())),
          }
        : null,
      keep: !channelId.startsWith('self:')
        ? {
            isKeeping: () => keeps(channelId, key),
            onKeep: (on) => (on ? startKeeping(channelId, key) : stopKeeping(channelId, key)),
          }
        : null,
      onAdd: async (text, { after = null } = {}) => {
        await change({ add: text })
        if (!after) return
        // A sub-item: place it under its parent, after the sub-items already there.
        const iid = myItems(channelId, key)?.body.add.at(-1)?.[0]
        const items = listsIn(channelId).find((x) => x.key === key)?.items ?? []
        if (!iid) return
        const newKey = `${app.me.userId}.${iid}`
        const order = items.map((i) => i.key).filter((k) => k !== newKey)
        let at = order.indexOf(after)
        if (at < 0) return
        while (items.find((i) => i.key === order[at + 1])?.parent === after) at++
        order.splice(at + 1, 0, newKey)
        await putSingleIn(channelId, makeNoteOrder(key, order, Date.now()))
      },
      onSearchTag: (tag) => openSearch(`#${tag}`, () => openList(channelId, key, back)),
      onMark: (itemKey, state) => change({ mark: [itemKey, state] }),
      // My own line, untouched by others: change it in place. Anyone else's (or mine after
      // someone changed it): a change on top, where the newest wins.
      onEdit: (itemKey, text) => {
        const it = listsIn(channelId)
          .find((x) => x.key === key)
          ?.items.find((i) => i.key === itemKey)
        return it?.by === app.me.userId && !it.fixed
          ? change({ edit: [itemKey.slice(23), text] })
          : change({ fix: [itemKey, text] })
      },
      onClaim: (itemKey, take) => claimLine(channelId, key, itemKey, take).catch(() => {}),
      onFlags: async (itemKey, flags) => {
        const mine = [...seenFor(channelId).values()]
          .filter((p) => p.userId === app.me.userId && p.kind === 'iflags' && p.body?.list === key)
          .sort((a, b) => b.ts - a.ts)[0]
        await putSingleIn(channelId, makeFlags(key, mine?.body, itemKey, flags, Date.now()))
        app.refresh()
      },
      onReorder: (order) =>
        putSingleIn(channelId, makeNoteOrder(key, order, Date.now())).then(() =>
          tendShares(channelId, key),
        ),
      onType: (type) =>
        putSingleIn(channelId, makeNoteType(key, type, Date.now())).then(() => {
          tendShares(channelId, key)
          app.refresh()
        }),
      // Share to…: a live, read-only copy in another chat or group.
      share: {
        places: () => allPlaces().filter((p) => p.channelId !== channelId && p.channelId !== SELF),
        sharedTo: () => sharesOf(channelId, key).map((s) => s.to),
        onShare: (to) => shareNote(channelId, key, to).then(() => app.refresh()),
        onStop: (to) =>
          stopSharing(sharesOf(channelId, key).find((s) => s.to === to)).then(() => app.refresh()),
      },
      onRename: (l) => openListForm(channelId, back, l),
      onClose: async () => {
        const l = listsIn(channelId).find((x) => x.key === key)
        await postIn(
          channelId,
          makeList(l.title, Date.now(), key.slice(23), true, l.kept, { w: l.w, stay: l.stay }),
        )
        if (keeps(channelId, key)) await stopKeeping(channelId, key)
      },
      // Who may write: null (everyone here), 'me', or the people chosen.
      writers: {
        people: () =>
          isGroupChannel(channelId)
            ? membersOf(channelId).filter((id) => id !== app.me.userId)
            : [],
        onSet: async (w) => {
          const l = listsIn(channelId).find((x) => x.key === key)
          await postIn(
            channelId,
            makeList(l.title, Date.now(), key.slice(23), false, l.kept, { w, stay: l.stay }),
          )
          app.refresh()
        },
      },
      onBack: back,
    })
  })
}

// ---- Polls (secret ballots, CAMPFIRE_V1.md 5.5) ----------------------------------------------

// This device's ballot key: made once, kept encrypted in the vault. Its public half is shared in
// each group ('bkey') so polls can include me in their ring of voters.
let ballotKeyPromise = null
function myBallotKey() {
  ballotKeyPromise ??= (async () => {
    const saved = await app.vault?.getShare('ballot-key-v1').catch(() => null)
    if (saved?.secret && saved?.pub) return saved
    const key = newBallotKey()
    await app.vault?.saveShare('ballot-key-v1', key).catch(() => {})
    return key
  })()
  return ballotKeyPromise.then((k) => ((app.ballotPub = k.pub), k))
}

async function shareBallotKey(gid) {
  const { pub } = await myBallotKey()
  const channelId = gchan(gid)
  if (ballotKeys([...seenFor(channelId).values()]).get(app.me.userId) === pub) return
  await putSingleIn(channelId, makeBallotKeyPost(pub, Date.now()))
}

function pollsIn(gid) {
  const members = getGroup(gid)?.members ?? []
  return polls([...seenFor(gchan(gid)).values()], { members, now: Date.now() })
}

let pollNet = null
// ---- Moving to a new phone (docs/MOVING_PHONES.md) ---------------------------------------------
// The move secret proves "I moved" to friends (`mv:c` commitments) and groups (`mvc`). It lives
// only on this phone, and goes to the new one when you move.
const MOVE_SECRET = 'move-secret-v2' // v1 went to recovery friends in test builds: retired
const RETIRED_SHARES = [
  'move-secret-v1',
  'move-secrets-old-v1',
  'recovery-gen-v1',
  'recovery-held-v1',
  'recovery-chosen-v1',
  'recovery-drops-v1',
  'restore-pieces-v1',
  'secure:campfire.heldmoves.v1',
  'secure:campfire.groupheld.v1',
  'secure:campfire.notme-dismissed.v1',
]

async function startMoveSecret() {
  if (!app.vault) return // nothing can be kept safely on this device: no moves from it
  const kept = await app.vault.getShare(MOVE_SECRET).catch(() => null)
  app.moveSecret = typeof kept === 'string' ? kept : newMoveSecret()
  if (kept !== app.moveSecret) await app.vault.saveShare(MOVE_SECRET, app.moveSecret)
  for (const name of RETIRED_SHARES) app.vault.forgetShare(name).catch(() => {})
  const check = () =>
    publishCommits()
      .then(shareMoveCommits)
      .then(publishGroupMoves)
      .catch(() => {})
  setTimeout(check, 30_000) // after friends have had a moment to connect
  setInterval(check, 5 * 60 * 1000)
}

const MOVING_KEY = 'campfire.moving.v1' // { from, contacts: [ids still to tell] }
// My ids on phones I moved from: messages I wrote there are still mine (read-only) here.
const MY_OLD_IDS_KEY = 'campfire.myoldids.v1'
function myOldIds() {
  try {
    const ids = JSON.parse(readSecure(MY_OLD_IDS_KEY) ?? '[]')
    return new Set(Array.isArray(ids) ? ids : [])
  } catch {
    return new Set()
  }
}

function readMoving() {
  try {
    const m = JSON.parse(readSecure(MOVING_KEY) ?? 'null')
    return m && USER_ID_RE.test(m.from) && Array.isArray(m.contacts) ? m : null
  } catch {
    return null
  }
}

// The new phone: show a living code and its words; your old phone scans it and sends
// everything (chats in parts first, then the rest).
async function openMoveHere(code) {
  showMessage('Getting ready…')
  try {
    ;[app.me] = await Promise.all([loadIdentity(), ensureTurn()])
  } catch {
    return showMessage("Couldn't load your identity. Try reopening Campfire.")
  }
  app.vault ??= await openVault()
  await useSecureStore(app.vault)
  const session = randomBase64url(32)
  const channel = await recoveryChannel(session)
  const words = await fingerprint(app.me.userId)
  const state = { kind: 'waiting', got: 0 }
  const parts = new Map() // index -> [[channelId, [post]]]
  let handed = null // { backup, parts, from }
  const img = el('img', { class: 'qr', alt: 'Move code (changes every few seconds)' })
  let shownFrame = -1
  let link = ''
  const draw = async () => {
    const frame = await makeFrame(session)
    if (frame.c === shownFrame) return
    shownFrame = frame.c
    const qr = qrcode(0, 'M')
    link = recoverLink(location.origin, app.me.userId, session, frame)
    qr.addData(link)
    qr.make()
    img.src = qr.createDataURL(6, 2)
  }
  await draw()
  const timer = setInterval(draw, 1000)
  const fresh = (d) => isFreshFrame(session, { c: d?.c, t: d?.t })
  const finish = async () => {
    if (state.kind === 'done' || !handed || parts.size < handed.parts) return
    state.kind = 'done'
    app.refresh()
    clearInterval(timer)
    await restoreFrom(handed.backup, [...parts.values()])
    // Tell the old phone it can forget everything (a few tries: it may be a moment behind).
    for (let i = 0; i < 5 && !(await room.sendGot(handed.from).catch(() => false)); i++)
      await new Promise((r) => setTimeout(r, 1000))
    setTimeout(() => room.leave(), 3000)
    afterName(code)
  }
  const room = startMoveRoom(channel, {
    onMsgs: async (_from, data) => {
      if (state.kind === 'done' || !Number.isSafeInteger(data?.i) || data.i < 0) return
      if (data.i >= MAX_MOVE_PARTS || !(await fresh(data))) return
      const part = await openMove(session, 'chats', data)
      if (!validChatPart(part)) return
      parts.set(data.i, part)
      state.kind = 'receiving'
      state.got = parts.size
      app.refresh()
      finish()
    },
    onMove: async (from, data) => {
      if (state.kind === 'done' || handed || !(await fresh(data))) return
      const backup = await openHandover(session, data)
      const n = data?.parts
      if (!backup || !Number.isSafeInteger(n) || n < 0 || n > MAX_MOVE_PARTS) return
      handed = { backup, parts: n, from }
      state.kind = 'receiving'
      app.refresh()
      finish()
    },
  })
  show((root) => {
    app.refresh = renderMoveHere(root, {
      img,
      words,
      onCopy: isRealApp() ? null : () => navigator.clipboard?.writeText(link).catch(() => {}),
      getState: () => state,
      onBack: () => {
        clearInterval(timer)
        room.leave()
        start(code)
      },
    })
  })
}
const MAX_MOVE_PARTS = 2000 // ~400 MB of chats at most

// Put everything in place. The phone keeps its own new identity; friends are told it moved.
async function restoreFrom(backup, chatParts = []) {
  const from = backup.me.userId
  const to = app.me.userId
  setName(backup.me.name)
  if (backup.me.face) setFace(backup.me.face)
  for (const c of backup.contacts) {
    try {
      addContact({
        userId: c.userId,
        name: c.name,
        pairSecret: c.pairSecret,
        via: c.via,
        sealed: c.sealed === true,
      })
      if (c.next && c.sealed !== true) setNextSecret(c.userId, c.next)
    } catch {
      // blocked or invalid: skip
    }
  }
  saveChains(mailchain.cleanChains(backup.chains ?? {}))
  const swap = (id) => (id === from ? to : id)
  for (const g of backup.groups) {
    try {
      const names = { ...g.names }
      if (from in names) ((names[to] = names[from]), delete names[from])
      const keys = { ...g.keys }
      delete keys[from] // that was the old phone's post key; this one publishes its own
      saveGroup({
        ...g,
        members: [...new Set(g.members.map(swap))],
        createdBy: swap(g.createdBy),
        names,
        keys,
        moved: from !== to ? { ...g.moved, [from]: to } : (g.moved ?? {}),
        addedAt: Date.now(),
      })
    } catch {
      // invalid or too many: skip
    }
  }
  app.moveSecret = backup.moveSecret
  await app.vault?.saveShare(MOVE_SECRET, backup.moveSecret).catch(() => {})
  // Libraries the old phone kept: this one keeps them now (in groups that came across).
  const keptGroups = new Set(listGroups().map((g) => gchan(g.id)))
  for (const [id, snap] of Object.entries(backup.kept ?? {})) {
    if (typeof id !== 'string' || !keptGroups.has(id.slice(0, id.indexOf('|')))) continue
    if (!snap || !Array.isArray(snap.lines) || typeof snap.title !== 'string') continue
    app.keeping.set(id, snap)
    await app.vault?.saveShare(`kept:${id}`, snap).catch(() => {})
  }
  await saveKeptIndex()
  // Chats: 1:1 with friends that came across, groups that came across, and "Just me". Posts
  // keep their author (replies, reactions and list items point at them); my own from before
  // show as mine (myOldIds).
  const friends = new Set(listContacts().map((c) => `direct:${c.userId}`))
  const groups = new Set(listGroups().map((g) => `group:${g.id}`))
  for (const part of chatParts) {
    for (const [channelId, posts] of part) {
      if (!friends.has(channelId) && !groups.has(channelId) && channelId !== SELF) continue
      await app.vault?.save(channelId, posts).catch(() => {})
    }
  }
  const old = Array.isArray(backup.oldIds) ? backup.oldIds.filter((id) => USER_ID_RE.test(id)) : []
  if (from !== to) writeSecure(MY_OLD_IDS_KEY, JSON.stringify([...old, from].slice(-5)))
  if (from !== to) {
    writeSecure(
      MOVING_KEY,
      JSON.stringify({ from, contacts: backup.contacts.map((c) => c.userId) }),
    )
    writeSecure(
      MOVING_GROUPS_KEY,
      JSON.stringify({
        from,
        groups: backup.groups.map((g) => g.id),
        until: Date.now() + MOVED_SHOWN_MS,
      }),
    )
  }
}

// After a move: tell each friend in our old 1:1 room "I moved" until they say "got it".
async function announceMove() {
  const moving = readMoving()
  if (!moving || !app.moveSecret) return
  for (const friendId of moving.contacts) {
    const contact = getContact(friendId)
    if (!contact) continue
    const old = await directChannel(moving.from, contact)
    const proof = await moveProof(contact.pairSecret, moving.from, app.me.userId)
    const reveal = await moveReveal(app.moveSecret, pairScope(friendId), moving.from)
    const hello = () => room.sendHello({ from: moving.from, to: app.me.userId, proof, reveal })
    let retry = null
    const room = joinMoveRoom(old, {
      onArrive: () => {
        hello()
        clearInterval(retry)
        retry = setInterval(hello, 30_000)
      },
      onOk: () => {
        clearInterval(retry)
        room.leave()
        const now = readMoving()
        if (!now) return
        const left = now.contacts.filter((id) => id !== friendId)
        if (left.length) writeSecure(MOVING_KEY, JSON.stringify({ ...now, contacts: left }))
        else writeSecure(MOVING_KEY, 'null')
      },
    })
  }
}

// Friends' commitments to their current move secret: { friendId: c } (moving.js pairScope).
const MOVE_COMMITS_KEY = 'campfire.movecommits.v1'
function readMoveCommits() {
  try {
    const all = JSON.parse(readSecure(MOVE_COMMITS_KEY) ?? '{}')
    return all !== null && typeof all === 'object' && !Array.isArray(all) ? all : {}
  } catch {
    return {}
  }
}
function keepMoveCommit(friendId, c) {
  if (!getContact(friendId) || !validCommit(c)) return
  const all = readMoveCommits()
  if (all[friendId] === c) return
  writeSecure(MOVE_COMMITS_KEY, JSON.stringify({ ...all, [friendId]: c }))
}
function forgetMoveCommit(friendId) {
  const all = readMoveCommits()
  if (!(friendId in all)) return
  delete all[friendId]
  writeSecure(MOVE_COMMITS_KEY, JSON.stringify(all))
}
// Mine, to each friend who's here.
const sentCommits = new Map() // friendId -> c
async function shareMoveCommits() {
  if (!app.moveSecret) return
  for (const [channelId, userId] of everyoneHere()) {
    if (!channelId.startsWith('direct:')) continue
    const c = await moveCommit(app.moveSecret, pairScope(userId), app.me.userId)
    if (sentCommits.get(userId) === c) continue
    if (await sendDirect(channelId, 'mvc', { c }).catch(() => false)) sentCommits.set(userId, c)
  }
}

// A friend's new phone says "I moved". Only their old phone had our pair secret and their move
// secret (neither ever leaves their phones), so it switches at once.
async function acceptMove(channelId, newId, data) {
  const contact = getContact(channelId.slice(7))
  if (!contact || !USER_ID_RE.test(newId) || newId === app.me.userId) return
  if (data?.from !== contact.userId || data?.to !== newId || isBlocked(newId)) return
  if (!(await checkMoveProof(contact.pairSecret, contact.userId, newId, data.proof))) return
  const commit = readMoveCommits()[contact.userId]
  // Both proofs, always: the pair secret alone was once seen by others (QR, introducer).
  if (!commit || !(await checkReveal(data.reveal, commit))) return
  await sendMoveOk(channelId, newId).catch(() => {}) // "noted": their new phone can stop asking
  await switchFriend(contact.userId, newId)
}

// A friend is on a new phone: same chat, new id. `pairSecret` (met again after a lost phone):
// the one from scanning; otherwise it stays.
async function switchFriend(
  friendId,
  newId,
  { pairSecret = null, sealed = false, notice = 'moved' } = {},
) {
  const contact = getContact(friendId)
  if (!contact) return
  const moved = moveContact(friendId, newId, { pairSecret, sealed, notice })
  forgetMoveCommit(friendId) // their new phone sends its own
  // Same pair secret: our key chain goes on. A new one: fresh keys when we're next online.
  const chains = readChains()
  const chain = chains[friendId]
  delete chains[friendId]
  delete chains[newId]
  saveChains(pairSecret || !chain ? chains : { ...chains, [newId]: chain })
  // Same conversation, new id: keep what we have, under the new room.
  // Posts keep their author (their old id): replies, reactions and list items point at them.
  const channelId = `direct:${friendId}`
  const newChannelId = `direct:${newId}`
  const posts = [...seenFor(channelId).values()]
  app.seen.set(newChannelId, new Map([...seenFor(newChannelId), ...seenFor(channelId)]))
  app.seen.delete(channelId)
  const mark = getReadMarks()[channelId]
  if (mark) markRead(newChannelId, mark)
  touchActivity(newId, Date.now())
  await app.vault
    ?.save(newChannelId, posts)
    .then(() => app.vault.forgetChannel(channelId))
    .catch(() => {})
  await leaveChannel(channelId).catch(() => {})
  app.channels.delete(channelId)
  app.wordsById.delete(friendId)
  if (!app.channels.has(newChannelId)) await connect(moved)
  // Waiting to seal our friendship: the room of the next secret is made from our ids too.
  await leaveChannel(nextChan(friendId)).catch(() => {})
  app.channels.delete(nextChan(friendId))
  if (moved.next && !moved.sealed) waitUnder(moved).catch(() => {})
  if (app.openChannel === channelId) openChat(getContact(newId) ?? moved)
  else app.refresh()
}

// Met a friend again on their new phone after they lost the old one (docs/MOVING_PHONES.md):
// you said so, in person. Only this phone switches; nobody else is told anything.
async function takeOverFriend(oldId, newContact) {
  if (oldId === newContact.userId || !getContact(oldId)) return
  // The old record (with the name I gave them) takes the place of the one just saved.
  await switchFriend(oldId, newContact.userId, {
    pairSecret: newContact.pairSecret,
    sealed: newContact.sealed === true,
    notice: 'newphone',
  })
}

const NEW_PHONE_MS = 7 * 24 * 60 * 60 * 1000 // "a friend's new phone?" offered this long

// Friends with this name (from a pairing just now): maybe their new phone.
const sameName = (a, b) => a.trim().toLowerCase() === b.trim().toLowerCase()
function maybeNewPhone(contact) {
  return listContacts().filter((c) => c.userId !== contact.userId && sameName(c.name, contact.name))
}

// ---- Moves in groups ----------------------------------------------------------------------------
// Every member publishes a commitment per group ahead of time (`mvc`); a moved phone reveals
// what's behind it (`moved`). The group secret can't prove anything: every member has it.

const MOVING_GROUPS_KEY = 'campfire.moving-groups.v1' // { from, groups: [gid], until }
const MOVED_SHOWN_MS = 30 * 24 * 60 * 60 * 1000 // keep saying "I moved" in groups for a month

// The move secret never leaves the member's phones, so a matching reveal switches at once.
async function considerMove(gid, newId, body) {
  const st = gstate(gid)
  st.checkingMove ??= new Set()
  if (st.checkingMove.has(newId)) return
  st.checkingMove.add(newId)
  try {
    const group = getGroup(gid)
    if (!group || newId === body.from || !group.members.includes(body.from)) return
    if (body.from === app.me.userId || group.moved?.[body.from]) return // the first move wins
    if (!(await checkReveal(body.reveal, group.commits?.[body.from]))) return
    const g = getGroup(gid)
    if (!g || g.moved?.[body.from] || !g.members.includes(body.from)) return
    const saved = saveGroup(applyMove(g, body.from, newId, body.c))
    syncMembers(gid, saved)
    const slot = gstate(gid).slots.get(newId)
    if (slot) groupFeed(gid, newId, slot)
    app.refresh()
  } finally {
    st.checkingMove.delete(newId)
  }
}

// Names of members whose group record I never see directly: from their signed `iam` posts.
function learnNames(gid) {
  const group = getGroup(gid)
  if (!group) return
  const st = gstate(gid)
  const names = { ...group.names }
  let changed = false
  for (const [id, p] of latestPerAuthor([...seenFor(gchan(gid)).values()], 'iam')) {
    if (!group.members.includes(id) || st.slots.get(id)?.name) continue // their own record wins
    const clean = p.body.name.trim().slice(0, 40)
    if (clean && names[id] !== clean) ((names[id] = clean), (changed = true))
  }
  if (changed) saveGroup({ ...group, names })
}

// Members' move commitments, remembered past retention (only from their own posts), from
// everything absorbed so far (slots and carried posts).
function learnCommits(gid) {
  const group = getGroup(gid)
  if (!group) return
  const commits = { ...group.commits }
  for (const [id, c] of moveCommits([...seenFor(gchan(gid)).values()])) {
    if (group.members.includes(id)) commits[id] = c
  }
  if (JSON.stringify(commits) !== JSON.stringify(group.commits ?? {})) {
    saveGroup({ ...group, commits })
  }
}

// My commitment in each of my groups (re-shared every few days so newcomers have it too).
async function publishCommits() {
  const secret = app.moveSecret
  if (!secret) return
  const now = Date.now()
  for (const g of listGroups()) {
    if (g.endedAt) continue
    const channelId = gchan(g.id)
    const c = await moveCommit(secret, g.id, app.me.userId)
    const mine = myLatest(channelId, 'mvc')
    if (mine?.body.c === c && now - mine.ts < RESHARE_MS) continue
    await putSingleIn(channelId, makeMoveCommit(c, now)).catch(() => {})
  }
}

// My post key in each group, signed by my identity key (idproof.js): members who never see my
// own record learn my key from this, and nobody else can vouch a key in my name.
async function publishPostKey(gid) {
  const g = getGroup(gid)
  if (!g || g.endedAt || !app.keyProof) return
  const channelId = gchan(gid)
  const mine = myLatest(channelId, 'pkey')
  if (mine?.body.k === app.postKey.pub && Date.now() - mine.ts < RESHARE_MS) return
  await putSingleIn(channelId, makePostKey(app.postKey.pub, app.keyProof, Date.now()))
}

// Once, on update: keys learned only because another member vouched for them can't be trusted
// (that member could have made them up). Each comes back from its owner's record or `pkey`.
const PROVEN_KEYS_FLAG = 'campfire.keys-proven.v1'
function forgetUnprovenKeys() {
  if (read(PROVEN_KEYS_FLAG) === '1') return
  for (const g of listGroups()) {
    const mine = g.keys?.[app.me.userId]
    saveGroup({ ...g, keys: mine ? { [app.me.userId]: mine } : {} })
  }
  write(PROVEN_KEYS_FLAG, '1')
}

// A restored phone: "I moved" in each group, for a month (re-shared like plans).
async function publishGroupMoves() {
  let moving
  try {
    moving = JSON.parse(readSecure(MOVING_GROUPS_KEY) ?? 'null')
  } catch {
    return
  }
  const secret = app.moveSecret
  if (!moving || !secret || !USER_ID_RE.test(moving.from) || !Array.isArray(moving.groups)) return
  const now = Date.now()
  if (now > moving.until) return writeSecure(MOVING_GROUPS_KEY, 'null')
  for (const gid of moving.groups) {
    if (!getGroup(gid)) continue
    const channelId = gchan(gid)
    const mine = myLatest(channelId, 'moved')
    if (mine?.body.from === moving.from && now - mine.ts < RESHARE_MS) continue
    const reveal = await moveReveal(secret, gid, moving.from)
    const c = await moveCommit(secret, gid, app.me.userId)
    await putSingleIn(channelId, makeMoved(moving.from, reveal, c, now)).catch(() => {})
  }
}

// The old phone, having scanned a new phone's move code: compare its words, then send everything
// and, once the new phone has it, forget everything here.
async function openMoveFrom(code) {
  if (!code.frame || !app.moveSecret) return goHome()
  const channel = await recoveryChannel(code.pairSecret)
  const words = await fingerprint(code.inviterId)
  let state = { kind: 'confirm' }
  const set = (next) => ((state = next), app.refresh())
  let got = null
  const room = startMoveRoom(channel, { target: code.inviterId, onGot: () => got?.() })
  const frame = { c: code.frame.c, t: code.frame.t }
  // Wait (briefly) for the new phone to show up in the room, then send.
  const deliver = async (send) => {
    for (let i = 0; i < 30; i++) {
      if (await send()) return true
      await new Promise((r) => setTimeout(r, 1000))
    }
    return false
  }
  const leave = () => {
    room.leave()
    goHome()
  }
  const move = async () => {
    if (!(await confirmOwner('Move your Campfire to a new phone'))) return
    set({ kind: 'sending', text: 'Sending everything to your new phone…' })
    const face = getFace()
    const backup = makeBackup(
      {
        me: { userId: app.me.userId, name: getName(), face: face?.emoji ? face : undefined },
        contacts: listContacts(),
        groups: listGroups(),
        moveSecret: app.moveSecret,
        chains: readChains(),
        oldIds: [...myOldIds()],
        kept: Object.fromEntries([...app.keeping].filter(([, snap]) => snap)),
      },
      Date.now(),
    )
    const parts = chatParts([...app.seen].map(([id, posts]) => [id, [...posts.values()]]))
    const arrived = new Promise((resolve) => (got = resolve))
    let ok = true
    for (const [i, part] of parts.entries()) {
      const sealed = await sealMove(code.pairSecret, 'chats', part)
      ok = ok && (await deliver(() => room.sendMsgs({ ...sealed, i, ...frame })))
      if (ok) set({ kind: 'sending', text: `Sending your chats… ${i + 1} of ${parts.length}` })
    }
    const sealed = await sealHandover(code.pairSecret, backup)
    ok = ok && (await deliver(() => room.sendMove({ ...sealed, parts: parts.length, ...frame })))
    const done =
      ok &&
      (await Promise.race([
        arrived.then(() => true),
        new Promise((r) => setTimeout(() => r(false), 120_000)),
      ]))
    if (!done) {
      return set({
        kind: 'error',
        text: 'Couldn’t reach the new phone. Nothing was changed here: show a new code and scan again.',
      })
    }
    set({ kind: 'moved' })
    room.leave()
    setTimeout(() => forgetThisPhone(), 4000)
  }
  show((root) => {
    app.refresh = renderMoveFrom(root, {
      words,
      getState: () => state,
      onMove: move,
      onBack: leave,
    })
  })
}

// After moving to a new phone: wipe Campfire here (friends, groups, messages, settings).
async function forgetThisPhone() {
  leaveAll()
  await app.vault?.forgetAll?.().catch(() => {})
  try {
    localStorage.clear()
  } catch {
    // nothing to clear
  }
  // Our data, and this phone's identity key: set up again, it's someone new (friends have moved
  // on to the new phone's id).
  for (const name of ['campfire', 'trystero_identity_v1']) {
    await new Promise((resolve) => {
      const req = indexedDB.deleteDatabase(name)
      req.onsuccess = req.onerror = req.onblocked = resolve
    })
  }
  location.reload()
}

function startPollNet() {
  let saveTimer = null
  pollNet = createPollNet({
    me: app.me.userId,
    ballotKey: myBallotKey,
    load: async () => (app.vault ? app.vault.getShare('polls-v1') : null),
    save: (state) => {
      clearTimeout(saveTimer)
      saveTimer = setTimeout(() => app.vault?.saveShare('polls-v1', state).catch(() => {}), 500)
    },
    send: (gid, kind, userId, data) => groupSend(gid, kind, userId, data),
    online: (gid) => groupOnline(gid),
    members: (gid) => getGroup(gid)?.members ?? [],
    keys: (gid) => ballotKeys([...seenFor(gchan(gid)).values()], getGroup(gid)?.members ?? []),
    poll: (gid, ref) => pollsIn(gid).find((p) => p.key === ref) ?? null,
    pollsOf: pollsIn,
    groups: () => listGroups().map((g) => g.id),
    now: Date.now,
    changed: () => app.refresh(),
  })
  setInterval(() => pollNet.tick().catch(() => {}), 60_000)
}

function openPollForm(gid, back = () => openGroup(gid)) {
  show((root) =>
    renderPollForm(root, {
      onCreate: async (fields) => {
        await shareBallotKey(gid)
        const ring = [
          ...ballotKeys([...seenFor(gchan(gid)).values()], getGroup(gid).members).values(),
        ]
        const post = makePoll(fields, ring, Date.now())
        await postToGroup(gid, post)
        openPoll(gid, `${app.me.userId}:${post.body.pid}`)
      },
      onBack: back,
    }),
  )
}

function openPoll(gid, key) {
  myBallotKey().catch(() => {})
  show((root) => {
    app.refresh = renderPoll(root, {
      me: app.me.userId,
      getPoll: () => pollsIn(gid).find((p) => p.key === key),
      myKey: () => app.ballotPub,
      myChoice: (ref) => pollNet?.myChoice(ref) ?? null,
      results: (p) => pollNet?.results(p) ?? null,
      nameOf: nameInChannel(gchan(gid)),
      onVote: (p, choice) => pollNet.vote(gid, p, choice),
      onAddOption: (p, text) => {
        const mine = [...seenFor(gchan(gid)).values()]
          .filter((x) => x.userId === app.me.userId && x.kind === 'popts' && x.body?.poll === p.key)
          .sort((a, b) => b.ts - a.ts)[0]
        return putSingleIn(gchan(gid), makeAddedOption(p.key, mine?.body, text, Date.now()))
      },
      onClose: (p) => {
        const raw = [...seenFor(gchan(gid)).values()]
          .filter((x) => x.kind === 'poll' && `${x.userId}:${x.body?.pid}` === p.key)
          .sort((a, b) => b.ts - a.ts)[0]
        const b = raw.body
        const fields = {
          q: b.q,
          opts: b.opts,
          multi: b.multi,
          open: b.open,
          when: b.when,
          closes: Date.now(),
        }
        return postToGroup(gid, makePoll(fields, b.ring, Date.now(), b.pid)).then(() =>
          pollNet.tick(),
        )
      },
      onMakePlan: (p, start) =>
        show((r) =>
          renderPlanForm(r, {
            initial: { title: p.q.replace(/\?$/, ''), start },
            onSave: async (fields) => {
              const post = makeEvent(fields, Date.now())
              await postToGroup(gid, post)
              openPlan(gchan(gid), `${app.me.userId}:${post.body.eid}`, () => openGroup(gid))
            },
            onBack: () => openPoll(gid, key),
          }),
        ),
      onBack: () => openGroup(gid),
    })
  })
}

// Plans must outlive message retention: re-share my upcoming plans (and my answers) every few
// days until they're over, as the same plan with a newer copy.
const RESHARE_MS = 3 * 24 * 60 * 60 * 1000
function resharePlans() {
  const now = Date.now()
  for (const channelId of app.seen.keys()) {
    if (!channelId.startsWith('direct:') && !isGroupChannel(channelId)) continue
    const list = plansIn(channelId)
    for (const e of staleOwnPlans(list, app.me.userId, now, RESHARE_MS)) {
      postIn(channelId, makeEvent(planFields(e), now, e.eid)).catch(() => {})
    }
    // Lists too: the creator re-shares an open list; everyone re-shares their items.
    for (const l of listsIn(channelId)) {
      const header = [...seenFor(channelId).values()]
        .filter((p) => p.kind === 'list' && `${p.userId}:${p.body?.lid}` === l.key)
        .sort((a, b) => b.ts - a.ts)[0]
      if (l.author === app.me.userId && header && now - header.ts > RESHARE_MS) {
        postIn(
          channelId,
          makeList(l.title, now, l.key.slice(23), false, l.kept, { w: l.w, stay: l.stay }),
        ).catch(() => {})
      }
      const mine = myItems(channelId, l.key)
      if (mine && now - mine.ts > RESHARE_MS) {
        putSingleIn(channelId, { ...makeItems(l.key, mine.body, {}, now) }).catch(() => {})
      }
    }
    // My rides for plans still ahead (D8), so an offer made weeks early outlives retention.
    for (const e of upcoming(list, now)) {
      const mine = [...seenFor(channelId).values()]
        .filter(
          (p) =>
            p.userId === app.me.userId &&
            p.kind === 'rides' &&
            p.body?.plan === e.key &&
            p.body?.at === e.start,
        )
        .sort((a, b) => b.ts - a.ts)[0]
      if (
        mine &&
        now - mine.ts > RESHARE_MS &&
        (mine.body.drive || mine.body.seat || mine.body.need)
      ) {
        const post = { id: randomBase64url(9), kind: 'rides', ts: now, body: mine.body }
        putSingleIn(channelId, post).catch(() => {})
      }
    }
    const answers = myLatest(channelId, 'rsvps')
    const live = new Set(upcoming(list, now).map((e) => e.key))
    if (answers && now - answers.ts > RESHARE_MS) {
      const on = Object.fromEntries(Object.entries(answers.body.on).filter(([k]) => live.has(k)))
      if (Object.keys(on).length)
        putSingleIn(channelId, makeRsvps(on, null, '', now)).catch(() => {})
    }
  }
  tendLibraries()
  tendShares()
}

// ---- Libraries: notes this phone helps keep alive (kinds.js keepPlan) -------------------------
//
// What this phone keeps lives in the vault's key store (encrypted, never pruned by retention):
// an index of libraries, and per library a snapshot of every line. Every few days (and after a
// change) it re-issues the lines of people who aren't around in its own `keep` post.
const KEPT_INDEX = 'kept-index-v1'
const keptId = (channelId, key) => `${channelId}|${key}`
const keeps = (channelId, key) => app.keeping.has(keptId(channelId, key))

async function loadKeeping() {
  app.keeping = new Map()
  const ids = (await app.vault?.getShare(KEPT_INDEX).catch(() => null)) ?? []
  for (const id of Array.isArray(ids) ? ids : []) {
    app.keeping.set(id, (await app.vault.getShare(`kept:${id}`).catch(() => null)) ?? null)
  }
}
const saveKeptIndex = () =>
  app.vault?.saveShare(KEPT_INDEX, [...app.keeping.keys()]).catch(() => {})

async function startKeeping(channelId, key) {
  if (!keeps(channelId, key)) {
    app.keeping.set(keptId(channelId, key), null)
    await saveKeptIndex()
  }
  await tendLibrary(channelId, key)
}

function forgetKeeping(id) {
  app.keeping.delete(id)
  saveKeptIndex()
  app.vault?.forgetShare(`kept:${id}`).catch(() => {})
}

async function stopKeeping(channelId, key) {
  const title =
    listsIn(channelId).find((x) => x.key === key)?.title ??
    app.keeping.get(keptId(channelId, key))?.title ??
    'Library'
  forgetKeeping(keptId(channelId, key))
  await putSingleIn(channelId, makeKeepStop(key, title, Date.now()))
}

async function tendLibrary(channelId, key) {
  const id = keptId(channelId, key)
  if (!app.keeping.has(id)) return
  // Left the group, or no longer friends: nothing to keep it for.
  const still = channelId.startsWith('direct:')
    ? Boolean(getContact(channelId.slice(7)))
    : listGroups().some((g) => gchan(g.id) === channelId)
  if (!still) return forgetKeeping(id)
  // Closed by its maker: nothing left to keep.
  const header = [...seenFor(channelId).values()]
    .filter((p) => p.kind === 'list' && `${p.userId}:${p.body?.lid}` === key)
    .sort((a, b) => b.ts - a.ts)[0]
  if (header?.body.closed) return stopKeeping(channelId, key)
  const prev = app.keeping.get(id)
  const list = listsIn(channelId).find((x) => x.key === key) ?? {
    key,
    title: prev?.title,
    items: [],
    fresh: {},
    gone: [],
  }
  if (!list.title) return
  const now = Date.now()
  const { snap, body } = keepPlan(list, prev, app.me.userId, now)
  if (JSON.stringify(snap) !== JSON.stringify(prev)) {
    app.keeping.set(id, snap)
    await app.vault?.saveShare(`kept:${id}`, snap).catch(() => {})
  }
  const mine = [...seenFor(channelId).values()]
    .filter((p) => p.userId === app.me.userId && p.kind === 'keep' && p.body?.list === key)
    .sort((a, b) => b.ts - a.ts)[0]
  const same = mine && !mine.body.stop && JSON.stringify(mine.body) === JSON.stringify(body)
  if (same && now - mine.ts < RESHARE_MS) return
  // An ordinary kept note: post only while carrying something (each post takes room in my
  // slot; the snapshot here is enough until someone's lines need carrying).
  if (list.stay && !list.kept && !body.lines.length && !body.gone && !mine) return
  await putSingleIn(channelId, makeKeep(body, now))
}

// ---- Notes shared elsewhere (2026-12-10): live, read-only copies kept up to date -------------
//
// "Share to…" shows one of my notes in another chat or group. This phone keeps each copy in step
// with the note where it lives (an `nshare` post there: lines, ticks, type), re-sent every few
// days like the note itself. Remembered in the vault: [{ from, key, to }].
const SHARES = 'note-shares-v1'
async function loadShares() {
  const saved = await app.vault?.getShare(SHARES).catch(() => null)
  app.shares = Array.isArray(saved) ? saved : []
}
const saveShares = () => app.vault?.saveShare(SHARES, app.shares).catch(() => {})
const sharesOf = (from, key) => app.shares.filter((s) => s.from === from && s.key === key)

async function shareNote(from, key, to) {
  if (app.shares.some((s) => s.from === from && s.key === key && s.to === to)) return
  app.shares.push({ from, key, to })
  await saveShares()
  await tendShare({ from, key, to })
}

async function stopSharing(share, title = null) {
  app.shares = app.shares.filter(
    (s) => s !== share && !(s.from === share.from && s.key === share.key && s.to === share.to),
  )
  await saveShares()
  const t = title ?? listsIn(share.to).find((x) => x.key === share.key)?.title
  if (t) await postIn(share.to, makeList(t, Date.now(), share.key.slice(23), true)).catch(() => {})
}

async function tendShare(share) {
  const { from, key, to } = share
  const l = listsIn(from).find((x) => x.key === key)
  const placeGone = !allPlaces().some((p) => p.channelId === to)
  if (!l || placeGone) return stopSharing(share)
  const now = Date.now()
  // The note's title in the other place: (re)made when it changes or gets old.
  const header = [...seenFor(to).values()]
    .filter(
      (p) =>
        p.kind === 'list' && p.userId === app.me.userId && `${p.userId}:${p.body?.lid}` === key,
    )
    .sort((a, b) => b.ts - a.ts)[0]
  if (
    !header ||
    header.body.closed ||
    header.body.title !== l.title ||
    now - header.ts > RESHARE_MS
  ) {
    await postIn(to, makeList(l.title, now, key.slice(23), false, false, { w: 'me' }))
  }
  const body = {
    list: key,
    type: l.type,
    // Only my own lines go along: others wrote theirs for the people where the note lives.
    lines: l.items
      .filter((it) => it.by === app.me.userId)
      .slice(0, MAX_SHARE_LINES)
      .map((it) => [it.key, it.text, it.state === 'done']),
  }
  const mine = [...seenFor(to).values()]
    .filter((p) => p.userId === app.me.userId && p.kind === 'nshare' && p.body?.list === key)
    .sort((a, b) => b.ts - a.ts)[0]
  if (mine && JSON.stringify(mine.body) === JSON.stringify(body) && now - mine.ts < RESHARE_MS)
    return
  await putSingleIn(to, makeNoteShare(body, now))
}

function tendShares(from = null, key = null) {
  for (const s of [...(app.shares ?? [])]) {
    if (from && (s.from !== from || s.key !== key)) continue
    tendShare(s).catch(() => {})
  }
}

function tendLibraries() {
  for (const id of [...app.keeping.keys()]) {
    const i = id.indexOf('|')
    tendLibrary(id.slice(0, i), id.slice(i + 1)).catch(() => {})
  }
}

// ---- Relays shared friend to friend (D6) -----------------------------------------------------

// Share the relays this phone can reach in each 1:1 chat (one post per friend, replaced), and keep
// the ones friends recommend for next time. Nobody's list is authoritative, not even Campfire's.
function shareRelays() {
  const urls = workingRelays()
  if (urls.length) {
    for (const c of listContacts()) {
      const channelId = `direct:${c.userId}`
      const mine = myLatest(channelId, 'relays')?.body.urls ?? []
      if (JSON.stringify([...mine].sort()) === JSON.stringify([...urls].sort())) continue
      setSingle(channelId, getName(), makeRelays(urls, Date.now()), getRetentionMs()).catch(
        () => {},
      )
    }
  }
  const friends = listContacts().map((c) =>
    [...seenFor(`direct:${c.userId}`).values()].filter((p) => p.userId === c.userId),
  )
  setExtraRelays(recommendedRelays(friends, RELAYS, MAX_EXTRA_RELAYS))
}

// Home tabs: Plans / Notes / Polls gather everything of that kind across "Just me",
// every chat and every group, labelled with where it lives. The chosen tab is remembered.
const HOME_TAB_KEY = 'campfire.hometab.v1'
function homeTabs() {
  const now = Date.now()
  const tab = ['chats', 'plans', 'notes', 'polls'].includes(read(HOME_TAB_KEY))
    ? read(HOME_TAB_KEY)
    : 'chats'
  const places = allPlaces()
  const back = goHome
  // Plans by when: Now / Today / This week / Later (repeating ones at their next date).
  const planGroups = { now: [], today: [], week: [], later: [] }
  for (const pl of places) {
    const found = planSections(plansIn(pl.channelId), now)
    for (const k of Object.keys(planGroups)) {
      planGroups[k].push(
        ...found[k].map((e) => ({
          e,
          where: pl.where,
          open: (key) => openPlan(pl.channelId, key, back),
        })),
      )
    }
  }
  for (const list of Object.values(planGroups)) list.sort((a, b) => a.e.start - b.e.start)
  const notesAll = places
    .flatMap((pl) =>
      listsIn(pl.channelId).map((l) => ({
        l,
        where: pl.where,
        open: (key) => openList(pl.channelId, key, back),
      })),
    )
    .sort((a, b) => b.l.ts - a.l.ts)
  const pollsAll = places
    .filter((pl) => pl.gid)
    .flatMap((pl) =>
      pollsIn(pl.gid).map((p) => ({ p, where: pl.where, open: (key) => openPoll(pl.gid, key) })),
    )
    .sort((a, b) => Number(a.p.closed) - Number(b.p.closed) || b.p.ts - a.p.ts)
  return {
    tab,
    onTab: (t) => {
      write(HOME_TAB_KEY, t)
      app.fadeNext = true
      goHome()
    },
    me: { name: getName(), userId: app.me.userId },
    onJustMe: openJustMe,
    plans: planGroups,
    finds: places
      .flatMap((pl) =>
        findsIn(pl.channelId)
          .filter((f) => f.chosen === null && !f.closed)
          .map((f) => ({ f, where: pl.where, open: (key) => openFind(pl.channelId, key, back) })),
      )
      .sort((a, b) => b.f.ts - a.f.ts),
    notes: notesAll,
    // List lines due today or earlier (D7), wherever they are.
    due: places.flatMap((pl) =>
      dueLines(listsIn(pl.channelId), dayKey(now)).map(({ list, item }) => ({
        list,
        item,
        where: pl.where,
        open: () => openList(pl.channelId, list.key, back),
      })),
    ),
    polls: pollsAll,
  }
}

// The "Just me" screen: my own plans, notes and lists.
function openJustMe() {
  show((root) => {
    app.refresh = renderJustMe(root, {
      name: getName(),
      getPlans: () => upcoming(plansIn(SELF), Date.now()),
      getLists: () => listsIn(SELF),
      onOpenPlan: (key) => openPlan(SELF, key, openJustMe),
      onOpenList: (key) => openList(SELF, key, openJustMe),
      onNewPlan: (kind) => newPlan(SELF, openJustMe, kind),
      onNewList: (asList) => openListForm(SELF, openJustMe, null, asList),
      getCapsules: () => capsulesIn(SELF),
      onOpenCapsule: (key) => openCapsuleScreen(SELF, key, openJustMe),
      onNewCapsule: () => openCapsuleForm(SELF, openJustMe),
      onBack: goHome,
    })
  })
}

// ---- Search (only what this phone keeps) ----------------------------------------------------

// Everywhere things live: "Just me", every chat, every group.
function allPlaces() {
  return [
    { channelId: SELF, where: 'Personal' },
    ...listContacts().map((c) => ({ channelId: `direct:${c.userId}`, where: `With ${c.name}` })),
    ...listGroups().map((g) => ({ channelId: gchan(g.id), where: `In ${g.name}`, gid: g.id })),
  ]
}

// Search everything this phone keeps, in sections: people and groups, plans, notes, polls,
// messages. A filter over what's already here; nothing leaves the device.
function searchAll(query) {
  const back = () => openSearch()
  const hit = (...texts) => texts.some((t) => typeof t === 'string' && matches(t, query))
  const clip = (t) => (t.length > 80 ? `${t.slice(0, 80)}…` : t)
  const people = [
    ...listContacts()
      .filter((c) => hit(c.name))
      .map((c) => ({
        avatar: { name: c.name, key: c.userId },
        title: c.name,
        subtitle: metInPerson(c) ? 'Friend' : 'Friend (introduced)',
        open: () => openChat(c),
      })),
    ...listGroups()
      .filter((g) => hit(g.name))
      .map((g) => ({
        avatar: { name: g.name, key: g.id, group: true },
        title: g.name,
        subtitle: `Group · ${g.members.length} members`,
        open: () => openGroup(g.id),
      })),
  ]
  const places = allPlaces()
  const plans = places
    .flatMap((pl) =>
      plansIn(pl.channelId)
        .map((e) => occurrence(e, Date.now()))
        .filter((e) => hit(e.title, e.place, e.note))
        .map((e) => ({
          icon: '📅',
          title: e.title,
          subtitle: [pl.where, e.place].filter(Boolean).join(' · '),
          ts: e.start,
          open: () => openPlan(pl.channelId, e.key, back),
        })),
    )
    .sort((a, b) => b.ts - a.ts)
  const notes = places
    .flatMap((pl) =>
      listsIn(pl.channelId).flatMap((l) => {
        const line = l.items.find((i) => hit(i.body))
        if (!hit(l.title) && !line) return []
        return [
          {
            icon: l.kept ? '📚' : l.type === 'list' ? '☑️' : '📝',
            title: l.title,
            subtitle: [pl.where, line ? clip(line.body) : ''].filter(Boolean).join(' · '),
            ts: l.ts,
            open: () => openList(pl.channelId, l.key, back),
          },
        ]
      }),
    )
    .sort((a, b) => b.ts - a.ts)
  const polls = places
    .filter((pl) => pl.gid)
    .flatMap((pl) =>
      pollsIn(pl.gid)
        .filter((p) => hit(p.q, ...p.options.map((o) => o.text)))
        .map((p) => ({
          icon: '🗳️',
          title: p.q,
          subtitle: `${pl.where}${p.closed ? ' · closed' : ''}`,
          ts: p.ts,
          open: () => openPoll(pl.gid, p.key),
        })),
    )
    .sort((a, b) => b.ts - a.ts)
  const messages = searchMessages(query).map((r) => ({
    avatar: { name: r.where, key: r.whereKey, group: r.group },
    title: r.where,
    subtitle: `${r.who}: ${r.text}`,
    ts: r.ts,
    open: r.open,
  }))
  return [
    { title: 'People and groups', items: people },
    { title: 'Events', items: plans, dated: true },
    { title: 'Notes', items: notes },
    { title: 'Polls', items: polls },
    { title: 'Messages', items: messages },
  ].filter((section) => section.items.length)
}

function searchMessages(query) {
  const found = []
  const clip = (t) => (t.length > 80 ? `${t.slice(0, 80)}…` : t)
  for (const contact of listContacts()) {
    const channelId = `direct:${contact.userId}`
    for (const m of chatView(channelId)) {
      if (!matches(m.text, query)) continue
      found.push({
        where: contact.name,
        whereKey: contact.userId,
        who: m.userId === app.me.userId ? 'You' : contact.name,
        text: clip(m.text),
        ts: m.ts,
        open: () => openChat(contact),
      })
    }
  }
  for (const group of listGroups()) {
    const gid = group.id
    for (const t of groupTopics(gid)) {
      const text = [t.body.title, t.body.text].filter(Boolean).join(' — ')
      if (matches(text, query))
        found.push({
          where: group.name,
          whereKey: gid,
          group: true,
          who: nameIn(group)(t.userId),
          text: clip(text),
          ts: t.ts,
          open: () => openTopic(gid, t.key),
        })
      const opts = { members: group.members, now: Date.now(), keepMs: getRetentionMs() }
      for (const c of commentsFor(groupPosts(gid), t.key, opts)) {
        if (!matches(c.body.text, query)) continue
        found.push({
          where: group.name,
          whereKey: gid,
          group: true,
          who: nameIn(group)(c.userId),
          text: clip(c.body.text),
          ts: c.ts,
          open: () => openTopic(gid, t.key),
        })
      }
    }
  }
  return found.sort((a, b) => b.ts - a.ts).slice(0, 100)
}

function openSearch(query = null, back = goHome) {
  show((root) =>
    renderSearch(root, {
      search: searchAll,
      onBack: back,
      query,
    }),
  )
}

// ---- Faces (emoji + colour) ------------------------------------------------------------------

// Everyone's newest face across all conversations; mine from this phone. Rebuilt at most once a
// second (avatars ask a lot while drawing a list).
let faceCache = { at: 0, map: new Map() }
function faceFor(userId) {
  if (Date.now() - faceCache.at > 1000) {
    const best = new Map()
    for (const seen of app.seen.values()) {
      for (const [id, p] of latestPerAuthor([...seen.values()], 'profile')) {
        if (!best.has(id) || p.ts > best.get(id).ts) best.set(id, p)
      }
    }
    const map = new Map()
    for (const [id, p] of best) if (p.body.emoji) map.set(id, p.body)
    faceCache = { at: Date.now(), map }
  }
  if (userId === app.me?.userId) return getFace()
  return faceCache.map.get(userId) ?? null
}
setFaceLookup(faceFor)

// Publish my face in a conversation if it isn't there yet (or changed). '' = my initial.
function shareFace(channelId) {
  const face = getFace() ?? { emoji: '', color: 0 }
  const current = latestPerAuthor([...seenFor(channelId).values()], 'profile').get(app.me.userId)
  if (
    current ? current.body.emoji === face.emoji && current.body.color === face.color : !face.emoji
  )
    return Promise.resolve()
  const post = makeProfile(face.emoji, face.color, Date.now())
  if (channelId.startsWith('direct:'))
    return setSingle(channelId, getName(), post, getRetentionMs()).catch(() => {})
  return writeGroupSlot(channelId.slice(6), (slot) => ({
    ...slot,
    posts: [...slot.posts.filter((p) => p.kind !== 'profile'), post],
  })).catch(() => {})
}

function changeFace(face) {
  setFace(face)
  faceCache.at = 0
  for (const channelId of app.seen.keys()) {
    if (channelId.startsWith('direct:') || channelId.startsWith('group:')) shareFace(channelId)
  }
  openSettings()
}

// A member's slot arrived. Learn new members, names and post keys, then take in posts and
// votes from members only. Slots from people we don't know yet wait until someone vouches.
const ENDED_KINDS = ['seal', 'dissolve']

function groupFeed(gid, userId, slot) {
  const st = gstate(gid)
  st.slots.set(userId, slot)
  let group = getGroup(gid)
  if (!group) return
  // An ended circle takes in nothing but the seal and "ended" records (to pass them on).
  if (group.endedAt) {
    const only = { ...slot, posts: (slot.posts ?? []).filter((p) => ENDED_KINDS.includes(p.kind)) }
    const fresh = absorb(seenFor(gchan(gid)), userId, only, 0)
    if (fresh.length) app.vault?.save(gchan(gid), fresh).catch(() => {})
    return app.refresh()
  }
  // Members who moved count under their new id everywhere (CAMPFIRE_V1.md 5.4). A restored
  // phone's proof is checked whether or not it already counts as a member (others may vouch).
  const moved = group.moved ?? {}
  const claims = [
    ...(slot.posts ?? []).map((p) => ({ ...p, userId })),
    ...seenFor(gchan(gid)).values(),
  ].filter((p) => p.kind === 'moved' && validKindBody('moved', p.body) && !moved[p.body.from])
  for (const p of claims) considerMove(gid, p.userId, p.body).catch(() => {})
  const norm = (id) => moved[id] ?? id
  const slots = new Map(
    [...st.slots]
      .filter(([id]) => !moved[id])
      .map(([id, s]) => [
        id,
        Array.isArray(s.admitted) ? { ...s, admitted: s.admitted.map(norm) } : s,
      ]),
  )
  let members =
    group.type === 'close'
      ? closeCircleMembers(group.createdBy, metEvidence(gid))
      : closeMembership(group.members.map(norm), slots)
  // Sealed circle: once sealed, exactly the sealed members — nobody else, ever. (The seal was
  // posted under the creator's id at the time.)
  const sealer = Object.keys(moved).find((from) => moved[from] === group.createdBy)
  const circle = circleState(seenFor(gchan(gid)), {
    ...group,
    createdBy: sealer ?? group.createdBy,
  })
  if (circle.sealed) members = circle.sealed
  members = [...new Set(members.map(norm))]
  const names = { ...group.names }
  let keys = { ...group.keys }
  for (const id of members) {
    const s = st.slots.get(id)
    if (s?.name) names[id] = s.name
    // Only their own record counts for their key (others' vouches aren't proof: idproof.js).
    if (s?.keys) keys = learnKeys(keys, id, s.keys, []).keys
  }
  const grew = members.length !== group.members.length
  const changed =
    JSON.stringify(names) !== JSON.stringify(group.names) ||
    JSON.stringify(keys) !== JSON.stringify(group.keys ?? {})
  const met = group.type === 'close' ? Object.fromEntries(metEvidence(gid)) : group.met
  const metChanged = JSON.stringify(met ?? {}) !== JSON.stringify(group.met ?? {})
  const membersChanged =
    members.length !== group.members.length || members.some((id) => !group.members.includes(id))
  if (membersChanged || changed || metChanged) {
    const pending = (group.pending ?? []).filter((id) => !members.includes(id))
    group = saveGroup({ ...group, members, names, keys, pending, met })
    syncMembers(gid, group)
  }
  const channelId = gchan(gid)
  const cutoff = forgetCutoff(channelId)
  for (const id of grew ? members : members.includes(userId) ? [userId] : []) {
    const s = st.slots.get(id)
    if (!s) continue
    const fresh = absorb(seenFor(channelId), id, s, cutoff)
    if (fresh.length) {
      app.vault?.save(channelId, fresh).catch(() => {})
      if (fresh.some((p) => p.kind === 'unsend')) purgeUnsent(channelId)
      spreadSoon(gid)
    }
    setVotes(gid, id, s.votes, s.v === 2 ? { vt: s.vt, vsig: s.vsig } : null)
  }
  learnCommits(gid)
  learnNames(gid)
  tendCapsules(gid).catch(() => {})
  connectLinks(gid).catch(() => {})
  tendDraws(gid).catch(() => {})
  tendSurprises(gid).catch(() => {})
  checkEnded(gid)
  // Close circle: someone new appeared that I've met → say so in my slot (auto-confirm).
  if (group.type === 'close') {
    const mine = (ownSlot(gchan(gid)) ?? app.mySlots.get(gid))?.admitted ?? []
    const met = metInCircle(gid)
    if (met.some((id) => !mine.includes(id))) writeGroupSlot(gid).catch(() => {})
  }
  app.refresh()
}

// ---- Sealed circles ------------------------------------------------------------------------

const circleOf = (gid) => circleState(seenFor(gchan(gid)), getGroup(gid))

async function sealCircle(gid) {
  const group = getGroup(gid)
  if (!group || group.type !== 'sealed' || group.createdBy !== app.me.userId) return
  if (circleOf(gid).sealed) return
  await postToGroup(gid, {
    id: randomBase64url(9),
    kind: 'seal',
    ts: Date.now(),
    body: { members: [...group.members] },
  })
}

// A sealed member left: the circle is over. Everything in it goes from this device; only the
// seal and the "ended" record stay for a week, so they can be passed on to members who were
// away (then the circle disappears completely).
const ENDED_KEEP_MS = 7 * 24 * 60 * 60 * 1000
function checkEnded(gid) {
  const group = getGroup(gid)
  const { ended } = circleOf(gid)
  if (!group || !ended || group.endedAt) return
  saveGroup({ ...group, endedAt: ended.ts, endedBy: ended.by })
  const channelId = gchan(gid)
  const seen = seenFor(channelId)
  const keep = [...seen.values()].filter((p) => p.kind === 'seal' || p.kind === 'dissolve')
  seen.clear()
  for (const p of keep) seen.set(`${p.userId}:${p.id}`, p)
  gstate(gid).votes.clear()
  gstate(gid).voteMeta.clear()
  app.vault
    ?.forgetChannel(channelId)
    .then(() => app.vault.save(channelId, keep))
    .catch(() => {})
  forgetReadMark(channelId)
  // Our own shared copy keeps only the seal and the "ended" record from now on.
  writeGroupSlot(gid, (slot) => ({
    ...slot,
    votes: {},
    posts: slot.posts.filter((p) => ENDED_KINDS.includes(p.kind)),
  })).catch(() => {})
}

// ---- The campfire vault -----------------------------------------------------------------------

// The group's vault, if any: the earliest valid definition from a member.
function vaultOf(gid) {
  const group = getGroup(gid)
  if (!group) return null
  let def = null
  for (const p of seenFor(gchan(gid)).values()) {
    if (p.kind !== 'vaultdef' || !group.members.includes(p.userId)) continue
    if (!def || p.ts < def.ts || (p.ts === def.ts && p.id < def.id)) def = p
  }
  return def
    ? { vaultId: def.body.vault, holders: def.body.holders, check: def.body, by: def.userId }
    : null
}

// Pieces received at creation, kept until saved (if this browser can't store).
const memoryShares = new Map()
const getShare = async (vaultId) =>
  memoryShares.get(vaultId) ?? (await app.vault?.getShare(vaultId).catch(() => null)) ?? null

async function createVault(gid) {
  const group = getGroup(gid)
  if (!group || vaultOf(gid)) return
  const online = new Set(groupOnline(gid))
  const others = group.members.filter((id) => id !== app.me.userId)
  if (others.some((id) => !online.has(id))) throw new Error('Not everyone is here')
  const holders = [app.me.userId, ...others]
  const key = newVaultKey()
  const vaultId = newVaultId()
  const shares = splitKey(key, holders.length)
  // Each piece goes privately to its holder (pairwise-encrypted, never to the whole group).
  for (let i = 1; i < holders.length; i++) {
    await groupSend(gid, 'vshare', holders[i], { vault: vaultId, share: shares[i] })
  }
  memoryShares.set(vaultId, shares[0])
  await app.vault?.saveShare(vaultId, shares[0]).catch(() => {})
  const check = await makeCheck(key, vaultId)
  key.fill(0) // the whole key is never kept anywhere
  await postToGroup(gid, {
    id: randomBase64url(9),
    kind: 'vaultdef',
    ts: Date.now(),
    body: { vault: vaultId, holders, iv: check.iv, ct: check.ct },
  })
}

// A piece arriving at creation time, from a member of the group.
async function receiveVaultShare(gid, fromUserId, data) {
  const group = getGroup(gid)
  if (!group?.members.includes(fromUserId)) return
  if (typeof data?.vault !== 'string' || !/^[A-Za-z0-9_-]{12}$/.test(data.vault)) return
  if (typeof data?.share !== 'string' || !/^[A-Za-z0-9_-]{43}$/.test(data.share)) return
  if (memoryShares.has(data.vault)) return
  memoryShares.set(data.vault, data.share)
  await app.vault?.saveShare(data.vault, data.share).catch(() => {})
  app.refresh()
}

// Opening together. Only in memory, only while the vault screen is open.
let opening = null // { gid, vaultId, holders, session, got: Map, key, shownFrame, img }

async function startOpening(gid) {
  const vault = vaultOf(gid)
  const mine = vault && (await getShare(vault.vaultId))
  if (!mine) return
  opening = {
    gid,
    vaultId: vault.vaultId,
    holders: vault.holders,
    check: vault.check,
    session: randomBase64url(32),
    got: new Map([[app.me.userId, mine]]),
    key: null,
    shownFrame: -1,
    img: el('img', { class: 'qr', alt: 'Vault opening code (changes every few seconds)' }),
  }
  await drawOpeningFrame()
  await tryOpen()
}

async function drawOpeningFrame() {
  if (!opening || opening.key) return
  const frame = await makeFrame(opening.session)
  if (frame.c === opening.shownFrame) return
  opening.shownFrame = frame.c
  const qr = qrcode(0, 'M')
  qr.addData(vaultLink(location.origin, app.me.userId, opening.session, frame))
  qr.make()
  opening.img.src = qr.createDataURL(6, 2)
}

// Another holder scanned my code and sent their piece.
async function receiveVaultGive(gid, fromUserId, data) {
  if (!opening || opening.gid !== gid || opening.key) return
  if (!opening.holders.includes(fromUserId) || data?.vault !== opening.vaultId) return
  if (!(await isFreshFrame(opening.session, { c: data.c, t: data.t }))) return
  try {
    const share = await openShare(
      opening.session,
      { vaultId: opening.vaultId, opener: app.me.userId, giver: fromUserId },
      { iv: data.iv, ct: data.ct },
    )
    if (!/^[A-Za-z0-9_-]{43}$/.test(share)) return
    opening.got.set(fromUserId, share)
  } catch {
    return
  }
  await tryOpen()
  app.refresh()
}

async function tryOpen() {
  if (!opening || opening.holders.some((h) => !opening.got.has(h))) return
  const key = combineShares(opening.holders.map((h) => opening.got.get(h)))
  if (!(await keyFits(key, opening.vaultId, opening.check))) {
    opening.failed = true
    return
  }
  opening.key = key
  opening.got.clear()
}

function lockVault() {
  opening?.key?.fill(0)
  opening = null
}

// I scanned someone's vault code: send my piece of every vault I share with them.
async function helpOpen(code) {
  let sent = 0
  for (const group of listGroups()) {
    const vault = vaultOf(group.id)
    if (!vault?.holders.includes(code.inviterId) || !vault.holders.includes(app.me.userId)) continue
    const share = await getShare(vault.vaultId)
    if (!share || !code.frame) continue
    const sealed = await sealShare(code.pairSecret, {
      vaultId: vault.vaultId,
      opener: code.inviterId,
      giver: app.me.userId,
      share,
    })
    await groupSend(group.id, 'vgive', code.inviterId, {
      vault: vault.vaultId,
      ...sealed,
      c: code.frame.c,
      t: code.frame.t,
    })
    sent++
  }
  return sent
}

async function vaultState(gid) {
  const group = getGroup(gid)
  const vault = vaultOf(gid)
  const nameOf = nameIn(group)
  if (!vault) {
    const online = new Set(groupOnline(gid))
    const missing = group.members.filter((id) => id !== app.me.userId && !online.has(id))
    return {
      kind: 'none',
      canCreate: missing.length === 0 && group.members.length >= 1,
      missing: missing.map(nameOf),
      memberCount: group.members.length,
    }
  }
  if (!vault.holders.includes(app.me.userId)) {
    return { kind: 'notHolder', holderCount: vault.holders.length }
  }
  if (opening?.gid === gid && opening.key) {
    const notes = []
    for (const p of seenFor(gchan(gid)).values()) {
      if (p.kind !== 'vaultnote' || p.body.vault !== vault.vaultId) continue
      if (!vault.holders.includes(p.userId)) continue
      try {
        notes.push({
          ts: p.ts,
          who: nameOf(p.userId),
          when: shortTime(p.ts),
          text: await openNote(opening.key, vault.vaultId, p.body),
        })
      } catch {
        // not readable with this key: skip
      }
    }
    notes.sort((a, b) => a.ts - b.ts)
    return { kind: 'open', notes }
  }
  if (opening?.gid === gid && opening.failed) {
    lockVault()
    return {
      kind: 'message',
      text: 'The pieces didn’t fit together. Try opening again, all together.',
    }
  }
  if (opening?.gid === gid) {
    return {
      kind: 'opening',
      img: opening.img,
      waitingFor: vault.holders.filter((h) => !opening.got.has(h)).map(nameOf),
    }
  }
  return { kind: 'locked', holders: vault.holders.map(nameOf) }
}

function openVaultScreen(gid) {
  const group = getGroup(gid)
  if (!group) return goHome()
  let state = { kind: 'message', text: 'Loading…' }
  let ticker = null
  show((root) => {
    const refresh = renderVault(root, {
      groupName: group.name,
      getState: () => state,
      onCreate: () => createVault(gid).then(update, () => update()),
      onOpenTogether: () => startOpening(gid).then(update),
      onHelpOpen: () =>
        show((r) =>
          renderScan(r, {
            onCode: (code) => (code.type === 'vault' ? helpOpenScreen(code, gid) : routeCode(code)),
            onBack: () => openVaultScreen(gid),
          }),
        ),
      onAddNote: async (text) => {
        const vault = vaultOf(gid)
        if (!opening?.key || !vault) throw new Error('Locked')
        const sealed = await sealNote(opening.key, vault.vaultId, text)
        await postToGroup(gid, {
          id: randomBase64url(9),
          kind: 'vaultnote',
          ts: Date.now(),
          body: { vault: vault.vaultId, ...sealed },
        })
        update()
      },
      onLock: () => (lockVault(), update()),
      onBack: () => openGroup(gid),
    })
    const update = async () => {
      state = await vaultState(gid)
      refresh()
    }
    app.refresh = update
    ticker = setInterval(() => drawOpeningFrame().then(update), 1000)
    update()
    // Leaving the screen locks the vault.
    return () => {
      clearInterval(ticker)
      lockVault()
    }
  })
}

async function helpOpenScreen(code, gid) {
  const sent = await helpOpen(code).catch(() => 0)
  show((root) =>
    renderVault(root, {
      groupName: getGroup(gid)?.name ?? '',
      getState: () => ({
        kind: 'message',
        text: sent
          ? 'Your key piece is on its way. The vault opens on their screen once everyone’s piece is in.'
          : 'You don’t hold a piece of a vault with this person, or the code was too old. Scan again.',
      }),
      onBack: () => openVaultScreen(gid),
    }),
  )
}

// Ended circles disappear completely after a week.
function sweepEnded() {
  for (const g of listGroups()) {
    if (g.endedAt && Date.now() - g.endedAt > ENDED_KEEP_MS) removeLocally(g.id)
  }
}

function setVotes(gid, userId, votes, meta) {
  const st = gstate(gid)
  const old = st.voteMeta.get(userId)
  if (meta && old?.vt > meta.vt) return // we already hold newer votes (carried)
  if (
    JSON.stringify(st.votes.get(userId) ?? {}) === JSON.stringify(votes) &&
    old?.vt === meta?.vt
  ) {
    return
  }
  st.votes.set(userId, votes)
  if (meta?.vsig) st.voteMeta.set(userId, { votes, ...meta })
  // Kept with the messages (encrypted), so scores survive while that member is offline.
  const body = meta?.vsig ? { votes, vt: meta.vt, vsig: meta.vsig } : votes
  const record = { userId, id: 'votes', kind: 'votes', ts: Date.now(), body }
  app.vault?.save(gchan(gid), [record]).catch(() => {})
}

function syncMembers(gid, group) {
  const channel = app.channels.get(gchan(gid))
  if (channel) channel.members.splice(0, channel.members.length, ...group.members)
  writeGroupSlot(gid).catch(() => {})
}

// ---- Carrying copies (spec v4 D2) ----------------------------------------------------------

const carryOpts = (gid) => ({
  members: getGroup(gid)?.members ?? [],
  keepFrom: Date.now() - getRetentionMs(),
})

// A member arrived: tell them what we hold, so they can send what we're missing.
function offerInventory(gid, userId) {
  const group = getGroup(gid)
  if (!group?.members.includes(userId) || userId === app.me.userId) return
  const inv = inventory(seenFor(gchan(gid)), gstate(gid).voteMeta, carryOpts(gid))
  groupSend(gid, 'have', userId, inv).catch(() => {})
}

// Something new arrived in a group: tell the other members I'm linked with what I now hold,
// so it travels on at once (groups have no shared room: members pass posts to each other).
const spreadTimers = new Map()
function spreadSoon(gid) {
  if (spreadTimers.has(gid)) return
  spreadTimers.set(
    gid,
    setTimeout(() => {
      spreadTimers.delete(gid)
      for (const id of new Set([...friendsIn(gid), ...linkPeers(gid)]))
        if (reachable(gid, id)) offerInventory(gid, id)
    }, 1500),
  )
}

// They told us what they hold: send what they lack. Always within my own groups (that's how a
// group travels: its members pass its signed posts to each other, nothing for strangers);
// "Keep the fire going" is about sealed messages for anyone, not this.
function answerInventory(gid, userId, inv) {
  if (!validInventory(inv)) return
  if (!getGroup(gid)?.members.includes(userId)) return
  const give = missingFor(inv, userId, seenFor(gchan(gid)), gstate(gid).voteMeta, carryOpts(gid))
  if (give.p.length || give.v.length) groupSend(gid, 'give', userId, give).catch(() => {})
}

// Carried posts and votes: verify every signature with the author's vouched post key.
async function receiveCarried(gid, fromUserId, give) {
  let group = getGroup(gid)
  if (!group?.members.includes(fromUserId) || !validGive(give)) return
  const channelId = gchan(gid)
  const seen = seenFor(channelId)
  const now = Date.now()
  const { keepFrom } = carryOpts(gid)
  if (group.endedAt) {
    give = { p: give.p.filter((p) => ENDED_KINDS.includes(p.kind)), v: [] }
  }
  const cutoff = forgetCutoff(channelId)
  // Members' signed post keys first, so their other posts in this batch can be checked.
  const learned = {}
  for (const { a, ...post } of give.p) {
    if (post.kind !== 'pkey' || !group.members.includes(a) || group.keys?.[a] === post.body?.k)
      continue
    const k = await keyFromPost(gid, a, post)
    if (k) learned[a] = k
  }
  if (Object.keys(learned).length) {
    const g = getGroup(gid)
    if (g) group = saveGroup({ ...g, keys: { ...g.keys, ...learned } })
  }
  const fresh = []
  for (const { a, ...post } of give.p) {
    const key = group.keys?.[a]
    if (!key || !group.members.includes(a) || seen.has(`${a}:${post.id}`)) continue
    if (!validCarriedPost(post, now) || post.ts < keepFrom || post.ts <= cutoff) continue
    if (!(await verify(key, postBytes(gid, a, post), post.sig))) continue
    const entry = { userId: a, ...post }
    seen.set(`${a}:${post.id}`, entry)
    fresh.push(entry)
  }
  if (fresh.length) {
    app.vault?.save(channelId, fresh).catch(() => {})
    if (fresh.some((p) => p.kind === 'unsend')) purgeUnsent(channelId)
    checkEnded(gid) // a carried "ended" record counts too
    spreadSoon(gid)
  }
  for (const { a, vt, votes, vsig } of give.v) {
    const key = group.keys?.[a]
    if (!key || !group.members.includes(a)) continue
    if ((gstate(gid).voteMeta.get(a)?.vt ?? -1) >= vt) continue
    const clean = Object.fromEntries(
      Object.entries(votes).filter(([k, v]) => TOPIC_KEY_RE.test(k) && (v === 1 || v === -1)),
    )
    if (Object.keys(clean).length !== Object.keys(votes).length) continue
    if (!(await verify(key, votesBytes(gid, a, vt, clean), vsig))) continue
    setVotes(gid, a, clean, { vt, vsig })
  }
  if (fresh.some((p) => p.kind === 'mvc')) learnCommits(gid)
  if (fresh.length || give.v.length) app.refresh()
}

// A group's posts as they now stand: edits applied, unsent ones gone (kinds.js applyChanges).
function groupPosts(gid) {
  const applied = applyChanges([...seenFor(gchan(gid)).values()], { validFor: validGroupBody })
  return new Map(applied.map((p) => [refOf(p), p]))
}

function groupTopics(gid, sort = 'top') {
  const group = getGroup(gid)
  if (!group) return []
  return topicList(groupPosts(gid), gstate(gid).votes, {
    members: group.members,
    now: Date.now(),
    keepMs: getRetentionMs(),
    sort,
  })
}

// Home row: latest topic or comment; bold if it's someone else's and newer than our last look.
function groupPreview(group, marks) {
  if (group.endedAt) return { preview: 'This circle has ended', unread: false, ts: group.endedAt }
  const keepFrom = Date.now() - getRetentionMs()
  const members = new Set(group.members)
  let last = null
  for (const p of groupPosts(group.id).values()) {
    if (
      !['topic', 'comment', 'reply'].includes(p.kind) ||
      !members.has(p.userId) ||
      p.ts < keepFrom
    )
      continue
    if (!last || p.ts > last.ts) last = p
  }
  if (!last) return { preview: '', unread: false }
  const text = (last.kind === 'topic' ? last.body.title : last.body.text).replace(/\s+/g, ' ')
  const since = marks[gchan(group.id)] ?? 0
  return {
    ts: last.ts,
    preview: `${nameIn(group)(last.userId)}: ${text.length > 60 ? `${text.slice(0, 60)}…` : text}`,
    unread: last.userId !== app.me.userId && last.ts > since,
    // "@": someone mentioned you since you last looked (no notification, ever).
    mentioned:
      mentionsOf([...seenFor(gchan(group.id)).values()], app.me.userId, {
        since,
        members: group.members,
      }).length > 0,
  }
}

function markGroupRead(gid) {
  let latest = 0
  for (const p of seenFor(gchan(gid)).values()) latest = Math.max(latest, p.ts)
  if (latest) markRead(gchan(gid), latest)
}

async function postToGroup(gid, post) {
  await writeGroupSlot(gid, (slot) => ({ ...slot, posts: [...slot.posts, post] }))
}

async function vote(gid, key, v) {
  await writeGroupSlot(gid, (slot) => {
    const votes = { ...slot.votes }
    delete votes[key] // re-adding moves it to the end: newest votes are kept first
    if (v) votes[key] = v
    return { ...slot, votes }
  })
}

async function createGroup(name, invitees = [], ceremony = true, type = 'open') {
  const secret = randomBase64url(32)
  const { id } = await groupKeys(secret)
  const group = saveGroup({
    id,
    name,
    secret,
    createdBy: app.me.userId,
    members: [app.me.userId],
    names: { [app.me.userId]: getName() },
    addedAt: Date.now(),
    type,
  })
  await connectGroup(group)
  // Friends picked on the start screen: invite each over your 1:1 connection (a vouch).
  for (const userId of invitees) {
    const contact = getContact(userId)
    if (contact) await inviteToGroup(group.id, contact).catch(() => {})
  }
  if (ceremony) openCeremonyHost(group.id)
  else openGroup(group.id)
}

function openCeremonyHost(gid) {
  // Everyone admitted in this ceremony was here together: say so (signed), so members who met
  // in person can open private links to each other (groups over friend links).
  const sid = randomBase64url(9)
  const here = []
  show((root) =>
    renderCeremonyHost(root, {
      me: { userId: app.me.userId, words: app.words },
      myName: getName(),
      getGroup: () => getGroup(gid),
      // Every member's ballot key I know, mine included, for the newcomer's first links.
      getBkeys: async () => {
        const group = getGroup(gid)
        const known = ballotKeys([...seenFor(gchan(gid)).values()], group.members)
        return {
          ...group.bkeys,
          ...Object.fromEntries(known),
          [app.me.userId]: (await myBallotKey()).pub,
        }
      },
      admit: (userId, name, bkey) => {
        const group = getGroup(gid)
        if (!group.members.includes(userId) && group.members.length >= MAX_MEMBERS) {
          throw new Error('Group full')
        }
        const members = group.members.includes(userId) ? group.members : [...group.members, userId]
        const saved = saveGroup({
          ...group,
          members,
          names: { ...group.names, [userId]: name },
          inPerson: [...(group.inPerson ?? []), userId],
          bkeys: { ...group.bkeys, ...(bkey ? { [userId]: bkey } : {}) },
        })
        connectLinks(gid).catch(() => {})
        syncMembers(gid, saved)
        if (!here.includes(userId)) here.push(userId)
        putSingleIn(gchan(gid), makePresent(sid, [app.me.userId, ...here], Date.now())).catch(
          () => {},
        )
        return saved
      },
      onDone: () => openGroup(gid),
    }),
  )
}

function openCeremonyJoin(code) {
  show((root) =>
    renderCeremonyJoin(root, {
      me: { userId: app.me.userId, words: app.words },
      myName: getName(),
      myBkey: async () => (await myBallotKey()).pub,
      code,
      onJoined: async (incoming) => {
        const existing = getGroup(incoming.id)
        const members = [...new Set([...(existing?.members ?? []), ...incoming.members])]
        const group = saveGroup({
          ...incoming,
          members,
          names: { ...incoming.names, ...existing?.names },
          bkeys: { ...incoming.bkeys, ...existing?.bkeys },
          // Everyone already here met me now; the host can tell me about later arrivals.
          inPerson: [
            ...new Set([
              ...(existing?.inPerson ?? []),
              ...incoming.members.filter((id) => id !== app.me.userId),
            ]),
          ],
          joinedVia: { host: code.inviterId, at: Date.now() },
        })
        if (existing) syncMembers(group.id, group)
        else await connectGroup(group)
        openGroup(group.id)
      },
      onBack: goHome,
    }),
  )
}

function openGroup(gid) {
  const group = getGroup(gid)
  if (!group) return goHome()
  clearNotifications(`group:${gid}`)
  show((root) => {
    const refresh = renderGroup(root, {
      group,
      getCircle: () => {
        const g = getGroup(gid)
        return {
          type: g?.type ?? 'open',
          sealed: Boolean(circleOf(gid).sealed),
          endedAt: g?.endedAt ?? null,
          endedBy: g?.endedBy ? nameIn(g)(g.endedBy) : null,
          isCreator: g?.createdBy === app.me.userId,
          close: g?.type === 'close' ? closeCircleInfo(gid) : null,
        }
      },
      onSeal: () => sealCircle(gid).catch(() => {}),
      onRemoveEnded: () => removeLocally(gid).then(goHome),
      getMemberCount: () => getGroup(gid)?.members.length ?? 0,
      getTopics: () => groupTopics(gid, 'calm'), // newest first; helpful ones linger a little
      myVote: (key) => gstate(gid).votes.get(app.me.userId)?.[key] ?? 0,
      onVote: (key, v) => vote(gid, key, v).catch(() => {}),
      nameOf: (id) => nameIn(getGroup(gid))(id),
      onNewTopic: () => openNewTopic(gid),
      onOpenTopic: (key) => openTopic(gid, key),
      getPlans: () => upcoming(plansIn(gchan(gid)), Date.now()),
      onOpenPlan: (key) => openPlan(gchan(gid), key, () => openGroup(gid)),
      onNewPlan: (kind) => newPlan(gchan(gid), () => openGroup(gid), kind),
      getPolls: () => pollsIn(gid),
      getDraws: () => drawsIn(gid),
      getPins: () =>
        pinsIn(gid)
          .map((p) => {
            if (p.what === 'note') {
              const l = listsIn(gchan(gid)).find((x) => x.key === p.on)
              return (
                l && {
                  title: l.title,
                  what: 'note',
                  open: () => openList(gchan(gid), p.on, () => openGroup(gid)),
                }
              )
            }
            const t = groupTopics(gid).find((x) => x.key === p.on)
            return t && { title: t.body.title, what: 'post', open: () => openTopic(gid, p.on) }
          })
          .filter(Boolean),
      // Spaces I can open (not mine to see until revealed).
      getSurprises: () =>
        spacesIn(gid)
          .filter((sp) =>
            sp.for === app.me.userId
              ? Boolean(sp.revealed)
              : sp.keys.has(app.me.userId) || sp.revealed,
          )
          .map((sp) => ({
            ...sp,
            forName: nameIn(getGroup(gid))(sp.for),
            forMe: sp.for === app.me.userId,
          })),
      onOpenSurprise: (sp) => openSpace(gid, sp.for, sp.kid, () => openGroup(gid)),
      onOpenDraw: (key) => openDraw(gid, key, () => openGroup(gid)),
      onOpenPoll: (key) => openPoll(gid, key),
      onNewPoll: () => openPollForm(gid),
      getLists: () => listsIn(gchan(gid)),
      getFinds: () => findsIn(gchan(gid)),
      onOpenFind: (key) => openFind(gchan(gid), key, () => openGroup(gid)),
      getChips: () => chipsIn(gchan(gid)),
      onOpenChip: (key) => openChip(gchan(gid), key, () => openGroup(gid)),
      onOpenList: (key) => openList(gchan(gid), key, () => openGroup(gid)),
      onNewList: (asList) =>
        asList === 'capsule'
          ? openCapsuleForm(gchan(gid), () => openGroup(gid))
          : openListForm(
              gchan(gid),
              () => openGroup(gid),
              null,
              asList === true,
              asList === 'wish',
              asList === 'asks',
              asList === 'library',
            ),
      getCapsules: () => capsulesIn(gchan(gid)),
      onOpenCapsule: (key) => openCapsuleScreen(gchan(gid), key, () => openGroup(gid)),
      onInfo: () => openGroupInfo(gid),
      onBack: goHome,
    })
    app.refresh = () => (refresh(), markGroupRead(gid))
    markGroupRead(gid)
  })
}

function openNewTopic(gid) {
  show((root) =>
    renderNewTopic(root, {
      groupName: getGroup(gid)?.name ?? '',
      onPost: async (title, text) => {
        await postToGroup(gid, makeTopic(title, text, Date.now()))
        openGroup(gid)
      },
      onBack: () => openGroup(gid),
    }),
  )
}

function openTopic(gid, key) {
  const channelId = gchan(gid)
  const opts = () => ({ members: getGroup(gid).members, now: Date.now(), keepMs: getRetentionMs() })
  const raw = (ref) => seenFor(channelId).get(ref)
  // After posting something that mentions people, say who (CAMPFIRE_V1.md 5.4 `mention`).
  const withMentions = async (post, who) => {
    await postToGroup(gid, post)
    const others = (who ?? []).filter((id) => id !== app.me.userId)
    if (others.length)
      await postToGroup(gid, makeMention({ userId: app.me.userId, ...post }, others, Date.now()))
  }
  const editTopic = (topic) =>
    show((root) =>
      renderNewTopic(root, {
        groupName: getGroup(gid)?.name ?? '',
        initial: topic.body,
        onPost: async (title, text) => {
          await postToGroup(gid, makeEdit(raw(key), { title, text }, Date.now()))
          openTopic(gid, key)
        },
        onBack: () => openTopic(gid, key),
      }),
    )
  show((root) => {
    app.refresh = renderTopic(root, {
      me: app.me.userId,
      groupName: getGroup(gid)?.name ?? '',
      isPinned: () => pinsIn(gid).some((p) => p.on === key),
      onPin: (pinned) => putSingleIn(channelId, makePin(key, 'post', pinned, Date.now())),
      getTopic: () => groupTopics(gid).find((t) => t.key === key),
      getComments: () => {
        const posts = groupPosts(gid)
        return commentsFor(posts, key, opts()).map((c) => {
          const target = c.kind === 'reply' ? posts.get(c.body.re) : null
          return {
            ...c,
            key: refOf(c),
            quote:
              c.kind !== 'reply'
                ? null
                : target
                  ? {
                      userId: target.userId,
                      text: target.kind === 'topic' ? target.body.title : target.body.text,
                    }
                  : { gone: true },
          }
        })
      },
      getReactions: () => reactionsFor([...seenFor(channelId).values()], app.me.userId),
      getMembers: () =>
        getGroup(gid)
          .members.filter((id) => id !== app.me.userId)
          .map((id) => ({ userId: id, name: nameIn(getGroup(gid))(id) })),
      myVote: () => gstate(gid).votes.get(app.me.userId)?.[key] ?? 0,
      nameOf: (id) => nameIn(getGroup(gid))(id),
      onVote: (v) => vote(gid, key, v),
      onComment: (text, who) => withMentions(makeComment(key, text, Date.now()), who),
      onReply: (re, text, who) => withMentions(makeReply(re, text, Date.now(), key), who),
      onEdit: (ref, text) => {
        const original = raw(ref)
        if (!original || original.userId !== app.me.userId) throw new Error('Not yours')
        return postToGroup(gid, makeEdit(original, text, Date.now()))
      },
      onEditTopic: editTopic,
      onUnsend: async (ref) => {
        const target = raw(ref)
        if (!target || target.userId !== app.me.userId) return
        const unsend = makeUnsend(target, Date.now())
        await writeGroupSlot(gid, (slot) => ({
          ...slot,
          posts: [...slot.posts.filter((p) => p.id !== target.id), unsend],
        }))
        purgeUnsent(channelId)
        if (ref === key) return openGroup(gid)
        app.refresh()
      },
      onReact: (ref, emoji) =>
        writeGroupSlot(gid, (slot) => ({
          ...slot,
          posts: [
            ...slot.posts.filter((p) => p.kind !== 'reacts'),
            makeReacts(myLatest(channelId, 'reacts')?.body.on, ref, emoji, Date.now()),
          ],
        })),
      onBack: () => openGroup(gid),
    })
    markGroupRead(gid)
  })
}

async function openGroupInfo(gid, note = '') {
  const group = getGroup(gid)
  const members = await Promise.all(
    group.members.map(async (id) => ({
      name: id === app.me.userId ? getName() : (group.names[id] ?? 'Someone'),
      words: await fingerprint(id),
      isMe: id === app.me.userId,
      userId: id,
    })),
  )
  show((root) =>
    renderGroupInfo(root, {
      group,
      members,
      note,
      sealed: Boolean(circleOf(gid).sealed),
      close: group.type === 'close',
      onVault: () => openVaultScreen(gid),
      onInvite: () => openCeremonyHost(gid),
      friends: listContacts()
        .filter((c) => !group.members.includes(c.userId))
        .map((c) => ({ userId: c.userId, name: c.name })),
      onAddFriend: async (userId) => {
        const contact = getContact(userId)
        if (!contact) return
        await inviteToGroup(gid, contact)
        openGroupInfo(gid, `Invite sent. ${contact.name} joins when they open Campfire.`)
      },
      onLeave: () => leaveGroup(gid),
      onBack: () => openGroup(gid),
    }),
  )
}

async function leaveGroup(gid) {
  const group = getGroup(gid)
  const circle = circleOf(gid)
  // Leaving a sealed circle ends it for everyone: say so (signed, carried to those away),
  // give it a few seconds to reach whoever is online, then go.
  if (group?.type === 'sealed' && circle.sealed && !circle.ended && !group.endedAt) {
    await postToGroup(gid, { id: randomBase64url(9), kind: 'dissolve', ts: Date.now(), body: {} })
      .then(() => new Promise((resolve) => setTimeout(resolve, 3000)))
      .catch(() => {})
  }
  await removeLocally(gid)
  goHome()
}

async function removeLocally(gid) {
  const channelId = gchan(gid)
  const vault = vaultOf(gid)
  if (vault) {
    memoryShares.delete(vault.vaultId)
    app.vault?.forgetShare(vault.vaultId).catch(() => {})
  }
  dismissInvite(gid)
  removeGroup(gid)
  app.channels.delete(channelId)
  app.seen.delete(channelId)
  app.groups.delete(gid)
  forgetReadMark(channelId)
  app.vault?.forgetChannel(channelId).catch(() => {})
  await leaveChannel(channelId)
}

// Custom install button: Chrome fires beforeinstallprompt when the PWA is installable.
function setupInstallButton() {
  const button = document.getElementById('install')
  let deferred = null

  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault()
    deferred = event
    button.hidden = false
  })
  button.addEventListener('click', async () => {
    if (!deferred) return
    button.hidden = true
    deferred.prompt()
    await deferred.userChoice
    deferred = null
  })
  window.addEventListener('appinstalled', () => {
    deferred = null
    button.hidden = true
  })
}

// registerType 'prompt': a new version never swaps in silently; the user taps Reload.
function setupServiceWorker() {
  if (!('serviceWorker' in navigator)) return
  // The Android app carries its own code (V1 decision D1): no service worker, and remove the one
  // the website-loading apps (0.3/0.4) registered, so the bundled code is what runs.
  if (isAndroidApp()) {
    navigator.serviceWorker
      .getRegistrations()
      .then(async (regs) => {
        if (!regs.length) return
        await Promise.all(regs.map((r) => r.unregister()))
        if (globalThis.caches) await Promise.all((await caches.keys()).map((k) => caches.delete(k)))
        if (navigator.serviceWorker.controller) location.reload()
      })
      .catch(() => {})
    return
  }
  const banner = document.getElementById('update')
  const updateSW = registerSW({
    onNeedRefresh() {
      banner.hidden = false
    },
    onRegisteredSW(_swUrl, registration) {
      if (!registration) return
      // Browsers only check for a new version on page load. Installed PWAs on Android are
      // usually resumed from the background instead, so check whenever the app comes back to
      // the foreground, and hourly while it stays open. Still prompt-only: nothing swaps in
      // until the user taps Reload.
      const check = () => {
        if (navigator.onLine) registration.update().catch(() => {})
      }
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') check()
      })
      setInterval(check, 60 * 60 * 1000)
    },
  })
  document.getElementById('reload').addEventListener('click', () => updateSW(true))
}

boot()
