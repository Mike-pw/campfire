// All app-wide constants. Pure data: also imported by vite.config.js at build time.

// Globally unique app ID. Every Campfire device shares it (the "global layer").
export const APP_ID = 'campfire-poc.mike-pw'

// The ONE real address. The browser stores identity keys and contacts per origin, so any other
// origin (Cloudflare previews, localhost) is a separate identity, and changing this value
// means everyone has to re-pair. Other origins show a "Preview build" banner.
export const CANONICAL_ORIGIN = 'https://campfire.mknoel88.workers.dev'
// On the real app, pairing is QR-only (no copy/paste of links), to keep "meet in person" the
// path of least resistance. Previews and localhost keep copy/paste for testing.
export const isRealApp = () => globalThis.location?.origin === CANONICAL_ORIGIN

// THE single list of signaling relays. Used for BOTH Trystero's relayConfig.urls and the
// build-time Content-Security-Policy connect-src, so the two can never drift apart.
// Changing relays = a new build (no user-editable relays: that would conflict with the CSP).
// Trystero 0.27: when relayConfig.urls is set, `redundancy` is ignored — every relay here is used.
// Chosen from Trystero's own default Nostr list; reachability checked 2026-11-20.
// Friends can recommend up to this many more (D6); used from the next start.
export const MAX_EXTRA_RELAYS = 3
export const RELAYS = [
  'wss://relay.primal.net',
  'wss://relay.snort.social',
  'wss://relay.ditto.pub',
  'wss://relay.wavlake.com',
  'wss://yabu.me',
]

// The newest Android app (android/app/build.gradle versionCode). The app loads its screens from
// the website, so screen changes reach everyone at once; only phone-level changes (notifications,
// NFC, background) need a new APK, and older apps then offer "Update". Bump with every APK.
export const LATEST_APK_CODE = 9 // 10 once 0.10.0 is published

export const MAX_TEXT = 500
export const MAX_UNKNOWN_BODY = 8192 // bytes of JSON, per post of an unknown kind
export const MAX_SLOT_BYTES = 65536 // one person's whole feed slot (Trystero's maximum)
export const MAX_POSTS = 50
const DAY_MS = 24 * 60 * 60 * 1000
// How long messages are kept on your device (Settings). TTL_MS is the longest choice: posts
// older than that are never accepted from anyone.
export const RETENTION_DAYS = [1, 7, 30]
export const DEFAULT_RETENTION_DAYS = 7
export const TTL_MS = 30 * DAY_MS
export const MAX_FUTURE_MS = 5 * 60 * 1000
export const EXPIRY_GRACE_MS = 10 * 60 * 1000 // validate accepts posts up to TTL + grace old
// Friends kept on this phone (V1 decision D3: ~Dunbar's number; local only, not a contract).
export const MAX_CONTACTS = 150
export const MAX_NAME = 32
export const SEND_INTERVAL_MS = 1000 // max 1 post / second
export const PAIR_TTL_MS = 10 * 60 * 1000

// Groups (spec v3 D4): formed in person ("campfire ceremony"), forum-style topics.
// 150 = Dunbar's number (V1 decision D3). Part of the V1 contract: other phones check it.
export const MAX_MEMBERS = 150
// Group types (2026-11-21): 'open' = Group (default), 'close' = Close circle (everyone has met
// everyone), 'sealed' = Sealed circle (fixed members once sealed; anyone leaving ends it).
export const GROUP_TYPES = ['open', 'close', 'sealed']
export const MAX_GROUPS = 10
export const MAX_TITLE = 120
export const MAX_TOPIC_TEXT = 2000
export const MAX_COMMENT = 1000
export const MAX_VOTES = 200 // votes held in one person's slot (newest topics win)
export const GROUP_SLOT_BUDGET = 60000 // bytes; under MAX_SLOT_BYTES with room to spare

// Optional TurnServerConfig[] (an array in Trystero 0.27), passed through by room.js.
// Never put TURN credentials in client code.
export const TURN_CONFIG = undefined
