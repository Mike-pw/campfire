# Campfire — future ideas (not built)

Prose only. None of this is in the POC. One rule constrains all of it:
**the global layer must never learn the social graph**, and **every connection starts in person.**

## Groups from contacts — the campfire ceremony

People who are physically together form a group: one phone shows a group QR, everyone present
scans it and compares words aloud. Only people who were there can join. The group is a channel
of type `'group'` (see `src/channels.js`) whose key is derived from a group secret; adding or
removing a member means rekeying. Alternatives considered: every member pairs with every other
member (strongest, impractical beyond ~5 people), or any member may bring in someone they met in
person (a chain of trust: easier, weaker).

## Friend-of-friend introductions

"Sam, meet Alex": I vouch for one contact to another. They receive a fresh shared secret via me
and the app labels them "introduced by Mike", not "met in person". Trust decays with distance and
introductions are capped at 2 hops, so nobody (no app, no nosy friend) can walk the whole graph.

## Distance: pairing over video

For family far away: pair during a video call while reading the words aloud. Same flow, marked
in the app as "met over video" so its weaker trust stays visible.

## Lost or replaced phone

- **Encrypted identity backup / move:** Trystero already exposes `exportUserIdentity` and
  `importUserIdentity`, a foundation for moving your key to a new device.
- **Link your own devices** in person (phone + laptop share one identity).
- **Social recovery:** a few trusted friends together vouch "this new phone is still Mike".
  Your in-person circle becomes your safety net, using the same trust model as pairing.

## Offline encrypted mailbox

Messages for an offline friend held by k replicas for up to 7 days (e.g. on a DHT or mutual
friends' devices), end-to-end encrypted. Hard part: who stores what for whom, and when, must not
reveal the social graph.

## Topic posts

Forum-style posts where an upvote means "I carry a copy", so popular posts live longer and
unwanted ones fade naturally.

## Local moderation

Each person or circle chooses what to carry and show. No global delete, no central authority.

## Scale

Today there is one room per contact (fine for 20). Larger circles need one rendezvous point per
device with contacts multiplexed through it, instead of one relay subscription per contact.

## Precedents

Secure Scuttlebutt (friend-of-friend gossip with hop limits; slow initial sync, onboarding
friction, "pub" relays) and Briar (in-person-first, privacy-focused messaging).
