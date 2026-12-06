# Groups only over private links

Status: approved by Mike 2026-12-05 and built: groups only over private links, by default.
Group secrets stay in the backup after all: with no shared room in use, the secret alone opens
nothing, and restoring still brings your groups back (once friends accept your move).

## The problem

Every group has one shared secret. It names the group's room on the relays, and anyone who knows
it can join that room and receive everyone's posts. The secret is in your recovery backup, so
three recovery friends working together could rebuild your backup and quietly read your groups.
Changing keys (docs/CHANGING_KEYS.md) closed this for 1:1 chats, but not for groups.

## The proposal

**Stop using the shared group room. Group traffic only travels over private links between two
people:** your 1:1 link with each friend in the group, and the link with each member you met at
the group's ceremony. Both are already built ("groups over friend links", spec v4 D1 and 8b);
today they run alongside the shared room. There's a test switch for links only.

Each link is a room only those two phones can open, and each side checks the other's identity
key (which no backup holds). So knowing the group secret gets you nothing: there's no room where
members talk. A restored phone gets its groups back once friends accept the move (held 3 days,
or straight away in person), through those same friends.

What changes for people:

- **Members who aren't connected to anyone in the group by a friendship or the ceremony** can't
  receive anything. Today they rely on the shared room. Fix: joining a group already happens in
  person, at the ceremony, so everyone who joins that way has links; new members are vouched in
  by a friend, so they have a link to that friend. The only people cut off are members of old
  groups made before the ceremony links existed (test groups only, today).
- **Slower spread in big groups:** posts hop friend to friend instead of reaching everyone in
  one room. Members' phones already pass group posts along (carrying copies, D2), so a post
  still reaches everyone, a little later.
- **Older apps** keep using the shared room. A mixed group works, but an older app is the hole,
  for its own messages. Fine for V1: everyone updates before launch.

## Also

- Take group secrets out of new backups. A restored phone learns each group's secret from a
  friend in it, after the move is accepted.
- Group posts are already signed per member, so nobody can post as you even today.

## Question for Mike

Retire the shared group room (links only), accepting that a member with no friend or ceremony
link in a group gets nothing? I think yes: it matches "met in person" and closes the last
backup hole. Estimate: 1–2 days, mostly testing groups with three or more phones at the end.
