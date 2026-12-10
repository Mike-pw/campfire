# Who can read, and who can pretend to be you

Checked 2026-12-06 on branch `carry-for-all`, after moving phones replaced social recovery. Every
way a message or a claim reaches a phone was traced through the code and checked against two
questions: **who besides the people meant to can read it**, and **who can make it look as if it
came from someone else**. Each finding below names its fix and the test that holds it in place.
What leaves the phone at the network level (relays, STUN, TURN) is in
[PRIVACY_AUDIT.md](PRIVACY_AUDIT.md).

The foundation everything else relies on: every phone has an identity key that Trystero keeps
in the browser's storage and that can never be exported. A phone's userId is made from that
key, and every connection proves it, so **in a room, a message's sender can't be faked**. What a
room's secret controls is who can _get into_ the room, and with it, what's posted there.

## Found and fixed in this pass

| #   | Finding                                                                                                                                                                                                                                                                                                               | Fix                                                                                                                                                                                                                                                                                                                                                                                                                                                            | Test                                                                                                                                                                      |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | **A friendship's secret was the one in the QR code.** Anyone who saw the code (over a shoulder, in a photo) could later get into that 1:1 room whenever only one of the two friends was online, and read what that friend had posted there. They could also fill the room's second seat and keep the real friend out. | Pairing now includes a key exchange: each phone puts a one-time public key in its hello, and the friendship's secret is mixed from both (`pairkeys.js`). Seeing the code no longer gets anyone in. Friendships made before this, or with an older app, are **not sealed** until fixed by #2.                                                                                                                                                                   | `tests/pairkeys.test.js`; browser test: both phones `sealed`, secret ≠ the code's                                                                                         |
| 2   | **An introduction's secret was made by the introducer**, who could therefore read the new friendship the same way.                                                                                                                                                                                                    | A friendship that isn't sealed **posts nothing to its room**: what you write waits on your phone ("Waiting here until you and Alex are online at the same time once"). The first time both phones are online, they make a fresh key chain together (the same exchange that changes the carried-message keys daily), take a new secret from it, meet under it, and from then on use only that. Applies to introductions and to every friendship from before #1. | `tests/contacts.test.js` ("sealing a friendship"), `tests/pairkeys.test.js`; browser test: Ben's message to Cal waited, then arrived once both were online; both `sealed` |
| 3   | **"I moved to a new phone" could be accepted on the pair secret alone** when a friend had no commitment on file for you. With #1 or #2 open, whoever knew that secret could have moved your friend's chat with you to their own phone.                                                                                | A move now always needs both proofs: the pair secret _and_ the reveal behind the move commitment your friend keeps for you (`mv:c`), which only your move secret can make.                                                                                                                                                                                                                                                                                     | `acceptMove` (main.js); `tests/moving.test.js` covers the proofs                                                                                                          |
| 4   | **In a group, one member could post as another**, to members who never hear from that person directly. Members learn each other's post-signing keys from each other's records, and the first key anyone vouched for won. A member could vouch a key of their own under your name before your real one arrived.        | Your phone's identity key now signs your post key, and you publish that in each group (`pkey`). A member's key is taken only from their own record (which comes over a link that proves who sent it) or from their `pkey`. Vouches from others count for nothing. On update, keys learned only from vouches were forgotten once; they come back from their owners within seconds.                                                                              | `tests/idproof.test.js` (a made-up key under someone's name is rejected); browser test: 3 members, all keys learned, posts arrive                                         |

## Every path, as it stands now

### Friends (1:1)

| Path                                    | Who can read                                                                                               | Who can pretend to be you                                                                                                                            |
| --------------------------------------- | ---------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| Pairing (scan, compare words)           | Only the two phones. Someone who saw the code can't get the secret (#1).                                   | Nobody: Trystero proves each phone's id, and you compare words made from both ids before saving.                                                     |
| Live chat (your 1:1 room)               | The two of you. A sealed room's secret was made by your two phones only.                                   | Nobody: the room only accepts your friend's id, and the id can't be faked.                                                                           |
| Messages carried by others              | The two of you. Sealed with a key that changes daily, from an exchange between your phones.                | Nobody else: only the two of you hold the key. (Your friend could make one that looks like yours _to you_.)                                          |
| Introductions                           | Until sealed, nothing is posted, so nobody can read anything. After that, the two of you.                  | **The introducer** could introduce someone else under a friend's name. Shown as "introduced by …", not "met in person"; compare words when you meet. |
| Moving phones (handover)                | Only the new phone: everything is sealed with the secret in its code and sent only to the id in that code. | Nobody: the old phone shows the new phone's words and needs your screen lock.                                                                        |
| "I moved" to friends                    | (no content)                                                                                               | Only your old phone could have handed over both proofs (#3).                                                                                         |
| "Is this Sam's new phone?" (lost phone) | (a fresh pairing, as above)                                                                                | Someone who looks like Sam, standing in front of you. The prompt is your judgment, in person, by design.                                             |

### Groups

| Path                                           | Who can read                                                                                                                                              | Who can pretend to be you                                                                                                                                                         |
| ---------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Group posts                                    | Members. They travel only over 1:1 links and private ceremony links; there's no shared room, so the group's secret alone opens nothing.                   | Nobody: every post is signed, and your key counts only from you (#4).                                                                                                             |
| Libraries (kept notes)                         | Members, like any group post. Keepers store a copy on their phone outside retention: that's what everyone who adds a line agrees to.                      | Your own lines: nobody (signed as yours). A keeper's copy of a departed member's line is the keeper's say-so, so it shows as "kept by the group", never under that member's name. |
| Membership (vouching, ceremony, close circles) | Members.                                                                                                                                                  | Nobody can add themselves. **Any member can vouch in someone they met** (that's the design of open groups); sealed circles fix the list.                                          |
| Private ceremony links                         | The two members. The room comes from their two ballot keys. A host who handed over a wrong key could stop a link from working, not get into it.           | Nobody: the link only accepts the other member's id.                                                                                                                              |
| Secret ballots                                 | Who voted what: no single member. The relay knows _someone_ sent something, the holder knows a vote but not whose; only the two together could link them. | Nobody: ballots are ring-signed by the members listed when the poll was made.                                                                                                     |
| Moves in groups                                | (no content)                                                                                                                                              | Only your move secret can reveal what's behind your commitment.                                                                                                                   |

### On the phone

| What                         | Who can read                                                                                                                  |
| ---------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| Stored messages and contacts | Campfire on that phone. Copied storage gives only ciphertext and times ([PRIVACY_AUDIT.md](PRIVACY_AUDIT.md)).                |
| An unlocked phone in a hand  | Whoever holds it, like every other app on it. The phone's screen lock is the guard. Moving away from a phone needs that lock. |

## Still true, said plainly

- **Who talks to whom**, and when, can be guessed by people carrying for you (the same envelope
  tag for one friendship on one day) and by your friends' phones. Hiding that is later (D11).
- **The web version** loads its code from the Campfire website each time, so whoever controls
  the website controls that code. The Android app has its code built in (D1).
- **The introducer is trusted** to introduce the right person: they're your friend, met in
  person, and the label says so.
- **An open group trusts its members** to vouch only for people they know.
- **Malware on a phone** can read what that phone can read.

## Checked

368 unit tests pass (`npx vitest run`). Three isolated test browsers over the public relays
(2026-12-06):

1. Ana and Ben paired: both sealed, and their secret is not the code's. A message was delivered.
2. Ana and Cal paired the same way.
3. Ana introduced Ben and Cal. Ben wrote to Cal while Cal hadn't accepted: the chat said it was
   waiting, and nothing was posted. Cal accepted; within seconds both were sealed, Ben's message
   arrived, and Cal's reply came back "Delivered".
4. Ana started a group with Ben and Cal. Cal's post reached Ana and Ben; each phone had all
   three members' keys.

To repeat on real phones in the final test: pairing (sealed), an introduction (waits, then
seals), and a group where two members only reach each other through a third.
