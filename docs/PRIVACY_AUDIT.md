# Privacy audit: what leaves your phone, and what stays on it

Who can read or pretend to be whom, path by path: [WHO_CAN_READ.md](WHO_CAN_READ.md).

Checked 2026-11-30 against the preview build (`main` at #115), using two isolated test browsers
("Ana" and "Ben") that were paired, in groups together and had messages, plans, notes and polls.
Method: every WebSocket frame and every WebRTC connection was recorded from page load with a
wrapper injected before the app started, and the browser's storage was read back directly.
The Android app runs the same code inside a WebView; checking its storage on a phone is still to
do (see the end of this document).

## What leaves the phone

| Where it goes                                                                           | What it sees                                                                                                            | What it never sees                                                                                 |
| --------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| **Nostr relays** (primal, snort, ditto, wavlake, yabu.me), used only to find each other | Hashed room topics, a random session id (`peerId`) with a nonce, and connection offers whose contents are **encrypted** | Names, user ids, message text, group names, IP addresses inside offers (the offers are ciphertext) |
| **STUN** (Google ×3, Cloudflare)                                                        | Your public IP address, so the phone can learn it, the same as any video call                                           | Anything about who you talk to                                                                     |
| **TURN** (Cloudflare, only when a direct connection fails)                              | Encrypted WebRTC traffic between two phones                                                                             | Contents (DTLS-encrypted end to end)                                                               |
| **The other phone**                                                                     | What you send it, end-to-end encrypted                                                                                  | Nothing you didn't send                                                                            |
| **The Campfire website**                                                                | Loading the app and fetching `/api/turn`                                                                                | Anything after that: no messages, contacts or analytics                                            |

**Evidence.**

- A page load and a full session produced WebSocket connections only to the 5 relays above.
  There were no other fetches apart from the app's own files and `/api/turn`.
- 218 EVENT frames were captured. Each was either a subscription to a hashed topic or an
  announcement of `{peerId, nonce}`.
- Every offer, answer and ICE candidate was base64 ciphertext. An automatic search for
  plain-text SDP or IP addresses matched 81 times. All 81 matches were the JSON _key_
  `"candidate"`, whose value was ciphertext. No plain text leaked.

**Known gap (being worked on).** The same `peerId` is used in every room for a whole session. A
relay that sees several hashed rooms announced with the same `peerId` can tell that one device is
in all of them. It still can't tell who the device is or what the rooms are. Fixing this means
a separate id per room, and later dropping the public relays altogether (introductions through
friends, and "keepers": friends' phones that help others find each other). That is item 3 of the
network plan in `CAMPFIRE_V1.md` 8b.

## What stays on the phone

| Store                            | Contents                                                                                                                                                                      | Protection                                                                                                                            |
| -------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| IndexedDB `campfire` / `posts`   | Messages, plans, notes and polls you keep (up to your retention setting)                                                                                                      | AES-GCM with a key the browser won't export. Clear per record: **only the post time** (for deleting old messages) and two opaque tags |
| IndexedDB `campfire` / `keys`    | Contacts, groups and their secrets; the blocked list; read marks, "Delivered", last-talked times, forget cutoffs, dismissed invites, move state; ballot keys; recovery pieces | The same AES-GCM key. The keys themselves are non-extractable                                                                         |
| IndexedDB `trystero_identity_v1` | Your identity key pair                                                                                                                                                        | Non-extractable                                                                                                                       |
| localStorage                     | Your own name, your face (emoji and colour), last home tab, uptime counter, relay list                                                                                        | Plain, and names no friend or group                                                                                                   |
| Cache Storage (website only)     | The app's own files, for offline use                                                                                                                                          | Contains no user data                                                                                                                 |

**Evidence.**

- Before #114 and #115, localStorage held contacts' pair secrets and group secrets, plus
  friend ids and group ids with timestamps. Vault records showed `direct:<friendId>` /
  `group:<id>` in the clear.
- After reloading the new build: 47 + 36 old records were re-sealed and 0 records still showed a
  conversation id. localStorage dropped to the five keys above. Chats, old messages and
  "Delivered" all still showed correctly. (With #114, a new message from Ana to Ben was also
  sent and showed as Delivered.)
- Unit tests check these properties: records reject being moved to another conversation,
  re-timed or tampered with; neither key can be exported; secrets never return to localStorage.

**What this protects against.** Someone who copies the storage files off the phone, for example
from a backup or a lost unlocked-bootloader device, gets ciphertext and timestamps. It does
**not** protect against someone using your phone while it's unlocked: the app opens normally for
them. The Android screen lock is the guard there.

## Still to check

- Android: inspect the WebView's storage in a debug build on a real phone, and confirm the same
  result. This needs the phone for about 20 minutes.
- Per-room session ids at the relays (above), then item 3.
