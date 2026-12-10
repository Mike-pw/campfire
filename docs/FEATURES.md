# What Campfire does

A tour of the app in screenshots. Everything here runs phone to phone: no accounts, no
servers keeping your things, nothing sent to a company. Friends, groups and everything in them
start with meeting in person.

Everything you make in Campfire is either an **Event** (it has a time) or a **Note** (it holds
information). Either one can live in three places: **Personal** (only on your phone), in a chat
with a **friend**, or in a **group**.

---

## Meet in person

<p>
<img src="screenshots/add-friend.png" width="260" alt="Add a friend: a code to scan">
<img src="screenshots/compare-words.png" width="260" alt="Compare three words out loud">
</p>

You add a friend by scanning a code on their phone, face to face. Both phones then show the
same three words; you read them out loud and tap **They match**. Nobody can add you from afar,
and nobody in the middle can pretend to be your friend.

## Chats and groups

<p>
<img src="screenshots/chat.png" width="260" alt="A chat between two friends">
<img src="screenshots/group.png" width="260" alt="A group with posts">
</p>

Chats are end to end encrypted and travel directly between phones. "Delivered" means it
reached their phone, nothing more: Campfire never tells anyone when you read something, when
you're online, or that you're typing.

Groups start with friends you've met. Posts are signed by whoever wrote them, so nobody can
put words in someone else's mouth.

## Events: anything with a time

<p>
<img src="screenshots/features/event-menu.png" width="260" alt="The + on the Events tab">
<img src="screenshots/features/event-form.png" width="260" alt="Making a Let's meet event">
<img src="screenshots/features/event.png" width="260" alt="An event with Going, Maybe, Can't and rides">
</p>

- **Let's meet:** a day, a time, a place. Going / Maybe / Can't, rides there and back, "Map"
  and "Add to calendar" that open your own apps.
- **Come by:** happening now, anyone here is welcome.
- **Find a day:** everyone marks which days work; the best one becomes the event.
- **Special day:** birthdays and anniversaries, every year, with a Memories note.
- **Time capsule:** sealed now, opened together on a date.

The **+** always fits the tab you're on: on Events it offers events, on Notes it offers notes.

## Notes: anything to keep or plan

<p>
<img src="screenshots/features/note-menu.png" width="260" alt="The + on the Notes tab">
<img src="screenshots/features/note-page.png" width="260" alt="A plain note that reads like a page">
</p>

A plain **Note** reads like a page: type or paste a few paragraphs and they flow as text.
`# ` starts a heading. Everyone in the chat or group can add to it.

<p>
<img src="screenshots/features/list.png" width="260" alt="A list with sub-items, progress and tags">
<img src="screenshots/features/list-tag.png" width="260" alt="The same list showing only #gear">
</p>

A **List** has checkboxes (one tap turns them on or off). Lines can have **sub-items**, and
the line above shows how many are done. Tags like `#gear` are tappable: show only those lines,
or search every note for them. Drag lines into order; a line brings its sub-items along.

Also under Notes: **Wish lists** (others mark what they're getting; you don't see it),
**Asks & offers** (borrow, lend, give away, lend a hand), and **Libraries** (below).

## Who can write, and notes that stay

<p>
<img src="screenshots/features/who-can-write.png" width="260" alt="Who can write: everyone, only me, or chosen people">
</p>

Whoever makes a note decides who can write in it: **everyone here**, **only me**, or **people
they choose**. Everyone else can read it. This is enforced by every phone, not just hidden:
lines from someone who may not write are ignored. Anyone who may write can also fix anyone's
line; it shows "edited by …".

Messages fade after the time you choose. Notes don't: the people in a note keep it alive on
their phones, even after someone leaves the group or loses their phone.

## Share a note, read only

<p>
<img src="screenshots/features/share-to.png" width="260" alt="Share to a friend or a group">
<img src="screenshots/features/shared-read-only.png" width="260" alt="A friend reading a shared note">
</p>

**Share to…** shows one of your notes to a friend or another group. They can read it, and
your changes appear for them within a minute. Stop sharing and it's gone from their phone.
Only your own lines go along: what others wrote stays with the people they wrote it for.

## Libraries: kept by the group

<p>
<img src="screenshots/library.png" width="260" alt="A library of how-to links kept by the group">
</p>

Built for a real crew of welders and mechanics who wanted a catalogue of how-to videos. A
library is a note the group agrees to keep: every line stays, even when the person who added
it leaves. Links open through a "Leaving Campfire" check, and search finds any line.

## Decide together

<p>
<img src="screenshots/features/poll.png" width="260" alt="A secret-ballot poll">
</p>

**Polls** use a real secret ballot: nobody, not even whoever made the poll, can see who voted
for what, and everyone votes once. Also: fair **draws** (who makes supper, Secret Santa),
**chip in** together, and **surprises** hidden from the person they're for.

## Everything in one place

<p>
<img src="screenshots/home.png" width="260" alt="Home: chats and groups">
<img src="screenshots/features/home-events.png" width="260" alt="Home: every event, soonest first">
<img src="screenshots/features/home-notes.png" width="260" alt="Home: every note">
</p>

Home gathers every event and note from every chat and group, each labelled with where it
lives. Search looks through everything on your phone, and nothing leaves it to do so.

## We are the network

<p>
<img src="screenshots/network.png" width="260" alt="Keep the fire going: help carry messages">
</p>

While Campfire is open it can pass sealed messages along for other people, and theirs carry
yours. Nobody but the sender and the person a message is for can open it. There is no company
server in the middle to switch off, sell, or read.

---

These screenshots are taken by a script (`tools/e2e/shots.mjs`) with three test people in real
browsers, so they show the app as it is. More detail: [the README](../README.md) and
[who can read what](WHO_CAN_READ.md).
