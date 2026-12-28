# Final multi-device test

Everything below is built on branch `carry-for-all` (PR #119) and checked in test browsers or
the emulator. This is the test on real devices that comes before the field test and locking V1.

**Devices:** Mike's phone, a second Android phone (on mobile data for the network tests), a
laptop browser, and an iPhone if one is around.

**The build:** Android 0.13.0, release-signed, published as `public/campfire.apk` (the
2026-12-06 test build was 0.12.0). Install over the existing app with `adb install -r …` or the
in-app "Update". **Never uninstall** (that would lose
the phone's identity and everything on it).

**After updating, once:** friendships made before 0.12.0 aren't sealed yet (see
docs/WHO_CAN_READ.md). Messages to such a friend wait on the phone until both phones are open
at the same time; then they seal themselves within seconds and everything waiting goes out.
Open Campfire on both phones together once, right after updating.

Tick each line; note anything odd next to it.

## 1. Friends

- [ ] **Pair two phones** (scan, compare words). Settings → Connection details shows the friend
      as "here". Send a message each way: "Delivered".
- [ ] **An old friendship seals:** with both updated phones open, a message that showed
      "Waiting here until you and … are online at the same time once" goes out by itself.
- [ ] **Introduce** two friends who don't know each other. Each accepts. One writes first while
      the other hasn't accepted: the chat says it's waiting. Once both have accepted and are
      online, the message arrives and replies come back "Delivered".
- [ ] **Carried messages:** close the friend's app, send a message, keep a third phone or the
      laptop open with "Keep the fire going" on, then open the friend's app away from you. The
      message arrives through the carrier.
- [ ] **Fresh keys** (`mb:fresh`): after the phones have been online together, a carried
      message still works the next day.

## 2. Moving phones

- [ ] **Move with the old phone:** on the "new" phone (any phone with a fresh Campfire), tap
      "Moving from another phone?". Scan its code with the old phone, compare words, confirm
      with the screen lock. Friends, groups and chats appear on the new phone; the old phone
      clears itself.
- [ ] **Friends switch at once:** a friend's chat shows "… moved to a new phone", and messages
      go to the new phone.
- [ ] **Groups switch:** a group post from the new phone shows under the same name for others.
- [ ] **Lost phone:** start fresh on a phone, pair with a friend again under the same name: the
      friend sees "Is this Sam's new phone?". Yes keeps the old chat; the old phone (if still
      on) gets nothing new.

## 3. Groups

- [ ] **Ceremony:** start a group with "show a code for people here"; two people scan. Posts go
      each way within a few seconds, with no friendships between the joiners.
- [ ] **Through a third member:** two members who only reach each other through a third (no
      friendship, not at the same ceremony) still see each other's posts, under the right
      names. This is the signed-key path (`pkey`, docs/WHO_CAN_READ.md #4).
- [ ] **Secret ballot:** a poll with three voters; the result counts all three.
- [ ] **Rides on a plan:** offer a ride, someone takes the seat, "can't make it" frees it.

- [ ] **Library:** in a group, + → Note… → Library ("Shop hacks"). Add a few video links with
      a few words each. Others see them, links open through "Leaving Campfire", search finds a
      line by a word in it, and the note says "On N phones". A second member adds a line (now
      a keeper too); a third taps "Help keep it on this phone".
- [ ] **Library outlives retention:** set one keeper's message setting to 1 day, close and
      reopen Campfire the next day: the library is all still there.
- [ ] **Events and Notes:** home and groups say **Events** (anything with a time: meet, come by,
      find a day, special day, time capsule) and **Notes** (note, list, wish list, asks & offers,
      library). Time capsules show under Events.
- [ ] **The + fits the tab:** in a group, on Notes the + offers note types straight away; on
      Events, event types; on More, polls and the rest. On Posts it's the full menu.
- [ ] **Main buttons at the bottom:** Share / Create / Save / Post sit in a bar at the bottom of
      the screen, also with the keyboard open. A list's ☑ Checkboxes chip turns them on and off.
- [ ] **Nothing cut off or wider than the screen:** long links and words in note lines wrap.
- [ ] **A note reads like a page:** in a plain note, paste a few paragraphs: they become lines
      that read as text. Enter starts a new line in the box; Add saves.
- [ ] **Who can write:** Note options → Who can write → Only me: the other phone reads it, with
      no add box and no ticking. Choose people: only they (and you) can write.
- [ ] **Change each other's lines:** someone else edits your line; you see it, "edited by …".
- [ ] **Notes stay:** "Kept alive by the people in it" shows on a new shared note. Someone who
      wrote lines leaves the group; a week or more later their lines are still there.
- [ ] **Share to…:** share a Personal note with a friend. They read it (no add box) and see your
      next line within a minute; stop sharing and it goes away for them. Share a group note
      with someone outside the group: only your own lines go along.
- [ ] **Sub-items and tags:** in a List, tap a line → "Add a sub-item"; it shows indented and
      the parent says "0/1 done". Tick it on another phone: "1/1 done" on both. Drag the parent:
      its sub-items come along. Add `#tools` to a line: tap the tag to show only those lines,
      then "#tools in all notes" opens search.

## 4. Getting the app

- [ ] **Give Campfire to a friend:** + → "Give Campfire to a friend" → Send Campfire → Quick
      Share to the second phone with Wi-Fi and mobile data off on both. The second phone
      installs it (allow installs from Quick Share / Files) and opens Campfire.
- [ ] **Updating a phone that got the app this way** later from the website works (same
      signing key).

## 5. The network (decides whether TURN goes, D12)

Settings → Connection details → "Test: direct connections only" on **both** phones (it turns
the relay fallback off; the same button turns it back on).

- [ ] Phone A on home Wi-Fi, phone B on **mobile data**: does B show as "here · direct"?
- [ ] Both on mobile data (different carriers if possible).
- [ ] At a café or other public Wi-Fi, if handy.
- [ ] Laptop browser ↔ phone on mobile data.

If direct works in most of these, TURN can be switched off for V1 (carried messages cover the
rest: they don't need both phones connected at once). If it fails often, keep TURN as the
fallback, and "doors" (phones that accept connections) become a post-V1 piece: they change how
phones find each other, not any message format, so they can come later.

## 6. Browsers

Checked automatically on 2026-12-07 (Playwright, two separate browsers on one Mac, public
relays, preview build of this branch): pair → both sealed, secret ≠ the code's → a message each
way, "Delivered".

| Pair                        | Result                                                                                                                         |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| Chrome ↔ Chrome             | Pass (2 s)                                                                                                                     |
| Chrome ↔ WebKit (Safari's)  | Pass (3 s)                                                                                                                     |
| WebKit ↔ WebKit, on one Mac | Can't test here: both hide local addresses and the preview has no relay fallback. Needs two real devices.                      |
| Firefox ↔ anything          | Can't test here: Playwright's Firefox makes no WebRTC connections on this Mac at all (not even to itself). Needs real Firefox. |

Three people (`tools/e2e/trio.mjs`), with Ben in WebKit and, in another run, Ana in WebKit:
pair, introduce → Ben's message waits while unsealed → both seal (about 1.5 s) → delivered →
group "Band" by invites → posts reach everyone, 3 of 3 keys. Five runs out of five passed, with no page errors.

2026-12-08: Chrome ↔ WebKit sometimes can't connect directly on one Mac with no relay fallback
("Found your friend, but your devices couldn't connect directly"): about 1 run in 4, the same
with the 2026-12-07 build, so it's this setup, not the code. Rerun; real phones have the relay.
`tools/e2e/library.mjs` (Chrome, three people): a library made, added to, kept on 3 phones,
links open through "Leaving Campfire", search finds a line.
`tools/e2e/notes.mjs` (Chrome, two people, 2026-12-10): the Notes tab's + goes straight to note
types; a sub-item added from the line menu shows indented with "0/1 done", the other phone ticks
it ("1/1 done" on both), the tag bar filters, "#mig in all notes" opens search with `#mig`.
Same script, later that day: "Only me" makes the note read-only for Sam; choosing Sam gives it
back; Sam's change to Maya's line shows "edited by Sam". `tools/e2e/share.mjs`: a Personal
note shared with a friend, read only, live, and removed when sharing stops. `page.mjs`: a pasted
paragraph becomes page lines. `tour.mjs`: nothing wider than a 360px screen.

The strict content policy holds in WebKit (one "refused stylesheet" warning came from
Playwright's screenshot tool, not from Campfire).

By hand:

- [ ] **iPhone Safari** ↔ Android app: pair, chat, "Add to Home Screen", reopen, still there.
- [ ] **Firefox** (desktop) ↔ phone: pair and chat.
- [ ] **Safari on a Mac** ↔ iPhone Safari (WebKit ↔ WebKit on two devices).

## 7. Afterwards

- [ ] Turn the relay fallback back on (unless we decide to remove it).
- [ ] Settings → Connection details: "Unexpected peers seen" is 0 on every phone.
- [ ] Battery: an unplugged overnight with "Keep the fire going" on, % used.
- [x] Merge PR #119 and publish APK 0.13.0 (`public/campfire.apk`, `LATEST_APK_CODE` 13),
      2026-12-28, ahead of the by-hand checks above: the field test covers them.
- [ ] Field test with real friends for a few weeks (see "Field test" below), then lock V1.

## 8. Field test

- Give friends the app phone to phone (Settings → "Give Campfire to a friend") or the website.
- Meet each friend in person once to pair; open Campfire together once after updating old
  friendships so they seal.
- Note anything odd with the date and both phones' versions (Android: phone Settings → Apps → Campfire).
- Still open from above: iPhone Safari, Firefox, Mac Safari; overnight battery.
