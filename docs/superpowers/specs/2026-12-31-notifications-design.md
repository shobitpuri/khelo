# Notifications, and who is online

Asked for by the owner on 31 December 2026: a notification system with its own sounds, and logged-in people can see who is online. "Not annoying Chrome notifications": built in, inspired by game consoles.

## What a player sees

- **A card**, like on a console: the picture pops in, the card opens, a thin line shows how long it stays (6 seconds, 12 when it needs an answer). Tap to open, swipe or × to close, a mouse on it holds it. One at a time.
- **Never the browser's.** Khelo asks for no permission and shows nothing when it is closed.
- **What is told:** somebody wants to be friends (Yes or No on the card), somebody said yes, an invitation to a room (Join), a kept game that goes on (Join), a friend who comes online (at most once in half an hour), a new achievement.
- **While you play**, only invitations show. The rest waits until the game is over. Settings: everything, invitations or nothing.
- **Nothing is lost:** the number on your picture, and the page **Now** behind it, with everything of the last 30 days.
- **Sounds:** four recordings to choose from under Settings (bell, kartal, kalimba, knock on wood), heard on a tap. An invitation is heard twice, higher the second time. The one sound switch mutes them too. Beside a big screen a phone stays silent.

## Who is online

- On **Now**: friends with what they play, and Invite. Then everybody else who is logged in, with name and picture only, and Add friend.
- **In a room's lobby**: friends who are online, and Invite. Invite on the page Now opens a room and sends the invitation by itself.
- "Who sees that I'm online?": everyone (at first), my friends, nobody. Only friends can invite.

## How it is built

- `web/app/live.js`: a quiet WebSocket (`hello` with role `me`) while a page is in front. `server/people/live.js` knows the lines, writes `people.online` every 30 seconds, and tells friends. Online means seen in the last 75 seconds, so it works with several servers.
- `server/people/notices.js`: the table `notices`. A new one is told at once, and one that another server wrote within 5 seconds.
- `web/app/notices.js`, `notices.css`: the card, the line of cards, when to show, the settings (`khelo-notices`, for this device). `web/app/me/told.js`: what each kind says and does, for the card and the list. A new kind needs a line there.
- `web/app/me/now.js`: the page.
- Tests: `tests/server/live.mjs`, `tests/online/notices.py`.

Not chosen: browser and push notifications (the owner finds them annoying), and a bell on Home (the picture already has the number, and phones have no room).
