# Moving phones, and losing one

Status: decided by Mike 2026-12-05. Replaces social recovery (recovery pieces held by friends),
held moves and "That's not me" (docs/CHANGING_KEYS.md, "Moves: hold them").

## Why social recovery went

Recovery let friends you picked rebuild your account if your phone was lost. That meant some
group of them could also rebuild it _without_ you. Each fix for that (holding moves for days,
"That's not me", recovery words) added something to understand or remember, and created new
gaps: a thief holding your old phone could tap "That's not me" and lock you out. Meanwhile
recovery saved little: messages disappear anyway, and friends are people you see.

The rule now: **your phone is you. If you lose it, your friends know your face.**

## Moving to a new phone (you have both)

1. New phone: "Moving from another phone?" It shows a code and its words.
2. Old phone: Scan. It shows the new phone's words; check they match, then confirm with your
   screen lock.
3. The old phone sends everything, sealed for that code: name, friends, groups, the keys of
   each friendship, the secret that proves moves, and your 1:1 chats and notes.
4. The new phone tells each friend and group "I moved" with proofs only those secrets can make.
   Friends and groups switch at once: those secrets never leave your phones, so only your old
   phone could have handed them over.
5. The old phone forgets everything.

Nothing is held, nothing can be disputed: the proof is the old phone itself.

## Losing a phone

Start fresh on the new phone. When you meet a friend, scan each other as on the first day.
Their app sees the name of a friend they already have and asks **"Is this Sam's new phone?"**.
Yes: the friendship carries on in the same chat, under the new phone; the old phone is cut off
from that friend. Groups: a friend in the group adds you back like any new member.

Each friend decides for themselves, in person. Nobody can switch you anywhere for anyone else.

A thief with your unlocked phone can use it as you until friends meet you again (the phone's own
screen lock is the protection there, as for every app on it).

## What changed in the code

- Gone: recovery pieces, choosing recovery friends, held moves, "That's not me" (`notme`,
  `mv:seen`, `mv:no`, `mv:yes`), the restore-from-friends screen.
- Kept: the move proofs (pair-secret proof plus move-secret commitment in 1:1, `mvc`/`moved` in
  groups), the daily mailbox key chain, links-only groups.
- Once, on update: the move secret is replaced, so a backup handed to friends by a test build
  can't prove a move; pieces kept for others are deleted.
