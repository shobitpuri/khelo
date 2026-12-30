# Accounts: optional logins, and what they bring

Asked for by the owner on 30 December 2026. Their conditions:

1. Every game, multiplayer included, works without logging in, exactly as before.
2. People who log in get more: multiplayer games that go on another day (the host gives a missing player's seat to a CPU), achievements, leaderboards, scores and times.
3. There is no email, so passwords are reset through the back room.
4. Nothing that works today may break, and the new things must be stable.

## The one rule

**Nothing waits for the database.** Without `DATABASE_URL` there is no trace of accounts. When the database is away, people play as guests and results wait in line until it is back. No game, room or page may ever fail because of accounts.

## What a player gets

- **An account:** a name and a password. No email, no phone number, no real name. A picture to pick. A **recovery code**, shown once, to set a new password alone.
- **Continue another day:** a game in a room is kept when everybody leaves, or when the host taps "Continue another day". It waits on Home for everyone with an account who played. Whoever opens it is the host: they see who is there and who isn't, and start when they like. An empty seat goes to a CPU player, and its owner can take it back at any time. Guests take their old seat by name.
- **Solo games and settings on every device.**
- **History and numbers:** games, wins, time, streaks, best points and times, and how you do against each friend.
- **Achievements,** each with its own progress.
- **Leaderboards:** this week and all time, friends or everyone.
- **Friends,** by name, and only when both agree.
- **Who sees my scores:** everyone, friends, or nobody.
- Change the name, picture and password; see the devices and sign them out; take a copy of everything; delete the account.

## Which results count

| Result | Runs where | Counts for |
| --- | --- | --- |
| A game in a room | On the server | Everything. A rating against other accounts |
| A challenge alone (Sudoku, Solitaire ...) | On the device, then **played again on the server**: it gave the chance numbers at the start, gets the list of moves, and works out the points and the time itself | Everything, best points and times |
| Other games on one screen | On the device | Your own numbers and achievements only |

The rating is Elo, pair by pair, only between accounts, from 1000. Beating the same weak player again and again is worth less each time. A board shows people with 5 rated games or more.

A run that was paused for more than 2 minutes, or played without a connection, counts for you but not on a board. This stops made-up scores. It can't stop somebody who copies the puzzle into a program.

## Safety

- Passwords: scrypt with a salt of their own, at least 8 characters, no common ones, never the name. Compared in constant time, also when the name doesn't exist.
- A login is a random token in an `HttpOnly`, `Secure`, `SameSite=Lax` cookie. The database only has its hash. A new password signs out every other device.
- Requests that change something must be JSON and come from Khelo's own address.
- Tries are limited per name and per address, on all servers together.
- **Forgot the password:** use the recovery code. Without it, "Ask for help" puts the name on a list in the back room. The owner makes sure it is really them, and gets a code to pass on: one use, 24 hours. The owner never sees or picks a password.
- The anonymous counts stay anonymous: they are never joined to an account.
- Names are checked for pretending to be Khelo, and the owner can rename or block somebody.

## How it is built

- Postgres, behind `server/people/database.js`. It makes its own tables (`schema.js`), one server at a time, and never changes a step that has shipped: it adds a new one.
- `accounts.js` (people, sessions, resets), `results.js` (what was played), `boards.js`, `friends.js`, `keeps.js` (rooms that go on), `saves.js` (solo games, settings), `runs.js` (playing a challenge again), `api.js` (`/me/...`).
- `web/engine/awards.js` holds the achievements, for the server and the pages.
- The room says when a game ends (`onEnd`) or empties (`onKeep`); it doesn't know what an account is beyond a number on a person.
- Tests run on a real Postgres inside Node (`@electric-sql/pglite`), so nobody needs to install one.

## In this order, each part complete before the next

1. Database, sign up, log in, recovery, the account page, the back room.
2. Results, numbers, history, achievements, leaderboards, friends.
3. Continue another day.
4. Solo games and settings on every device.
