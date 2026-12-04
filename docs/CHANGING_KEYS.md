# Changing keys for carried messages

Status: proposal, for review before building. Part of V1 (D11).

## The problem

When a friend is away, Campfire seals a copy of your message and other users' phones carry it
(up to 3 hops, kept up to 7 days). Today the seal is one fixed key per friendship, worked out
from the secret the two of you agreed when you paired in person.

That secret also goes into your recovery backup, the pieces your friends hold. So:

- **Anyone who ever learns that one secret can open every carried copy they've collected**, past
  and future. A carrier who quietly keeps copies past 7 days, plus a stolen unlocked phone later,
  reads a whole friendship's carried history.
- **Three recovery friends who collude** can rebuild your backup, and with it open your carried
  messages without you knowing.
- The secret also makes the daily labels on the envelopes, so whoever has it can tell which
  envelopes belong to which friendship.

None of this touches messages sent while you're both online: those go directly, on a link whose
keys are thrown away afterwards.

## The proposal

Three small changes, all inside `src/mailbox.js` and the 1:1 room.

**1. A new key every day, and yesterday's is destroyed.**
Each friendship keeps a key chain. Tomorrow's key is made from today's by a one-way step, so you can
go forward but never back. Each phone keeps only the keys for the days a carried copy can still be
around (about 9 days) and deletes the older ones. The daily labels come from the same chain.
A phone taken today can't open copies from two weeks ago, even if someone kept them.

**2. Fresh keys whenever the two of you are online together.**
When your phones connect directly, each makes a brand-new one-time key pair and sends the public
half. Both combine them (ECDH, built into every browser) with the current chain into a new chain.
Someone who stole your keys loses them at your next meeting: the new chain needs a secret that
never left either phone. Pairing in person does this straight away.

**3. The chain is not in the recovery backup.**
The backup still restores your friends and groups (what it's for). It doesn't restore the ability
to open carried messages. A restored phone gets fresh keys with each friend the first time they're
online together, and in the meantime anything it missed arrives the normal way, directly from the
friend's own copy. So three colluding friends can rebuild your friend list, but not read your
carried messages.

## What it protects, and what it doesn't

| Situation | Today | With this |
|---|---|---|
| A carrier keeps copies and later gets the friendship's secret | Reads everything | Reads only the last ~9 days, and only until you two next meet |
| Three recovery friends collude | Can read carried messages | Can't |
| Phone stolen and unlocked | Reads everything on it | Same: messages on the phone are the phone's (screen lock protects them) |
| Who talks to whom | Labels linkable with the secret | Labels change daily with the chain |
| Messages while both online | Direct, keys thrown away | Unchanged |

It doesn't hide that envelopes exist, their timing, or which phone handed them over (that's the
later anonymity work, not claimed in V1).

## Details

- **Day keys:** `chain(d+1) = HKDF(chain(d), "campfire/mailbox-chain/v2")`; envelope key and tag
  are both derived from `chain(d)`. Kept window: today − 8 to today + 1 (covers 7-day expiry and
  clock skew).
- **Fresh start:** each side sends `{ pub, since }` on the 1:1 link. New chain =
  `HKDF(ECDH(mine, theirs) ‖ current chain, sorted public keys)`. A side seals with the new chain
  only after it has the friend's half (then both have it). The previous chain is kept for 9 days to
  open copies already on their way, then deleted. If both start at once, the sorted keys give both
  sides the same result.
- **How often:** at most once a day per friendship, on connect. Cost: one small message and one
  ECDH, under a millisecond.
- **Upgrade:** a friendship with no chain yet keeps the old fixed key, and both sides still accept
  it, until its first fresh start. Older apps keep working; the old key is retired once both sides
  have a chain.
- **Groups:** groups carried by strangers are a separate V1 item; their keys get the same
  treatment (daily chain, refreshed when members meet) when that's built.

## The same rule for moves: nothing silent

Found while checking this. Restoring your backup lets the new phone tell each friend "I moved",
and friends accept it at once: three colluding recovery friends could take over your
friendships, with your real phone quietly cut off. Your real phone holds the one thing a backup
can never contain, its identity key (not exportable), so:

1. **Friends hold a move for 3 days.** The chat says "Mike says they moved to a new phone.
   Compare words when you meet." Comparing words in person accepts it straight away.
2. **The old phone cancels it.** If the old identity is seen in the room during the hold (Trystero
   proves who it is), the move is dropped and the friend sees "Mike's old phone is still active:
   this move wasn't them."
3. **Your phone raises an alarm.** The old phone already receives the "I moved" hello in its own
   room (`onMoveHello`); it now says "Someone is trying to restore you on another phone."

Price: a genuine move reaches friends you don't meet in person after up to 3 days. Proposed;
Mike to confirm the 3 days.

## Not covered (said plainly in the docs)

An unlocked phone in someone else's hands, malware on the phone, and the timing of who talks to
whom. Before V1 is locked: one pass answering "who can read or impersonate what" for every
path, each rule with a test.

## Questions for Mike

1. **After a restore, carried messages for you wait until each friend is online with you once**
   (direct sync still delivers them, just not through carriers). OK? I think it's the right price.
2. **Daily, not per message.** Signal changes keys on every message. Here copies sit on carriers
   for up to 7 days anyway, so per-message keys add a lot of complexity for very little. Daily
   seems right to me.

Estimate: 2–3 days with tests, before the groups and introductions work.
