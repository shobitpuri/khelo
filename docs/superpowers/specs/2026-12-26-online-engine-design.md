# Khelo online engine: ground-up design

**Status:** waiting for the owner's approval. Facts behind it: `2026-12-26-online-engine-findings.md`.

## Why

Online play should feel like everyone sits at the same table: your own move shows at once, everyone else sees it a blink later, and nothing freezes, jumps, repeats or gets lost. The owner wants this built properly, not patched, with the player's experience first, and able to grow across many servers when Khelo moves to a cloud.

Today a browser on the host's phone (or the TV page) runs the game and the server only passes messages on. Every move crosses the internet four times, one phone falling asleep stops everyone, and a room dies with its server. No patch changes that.

## The idea

**The server runs the game. Every device is a window onto it.** The rules become plain code with no screen in it. The same rules run on the server for rooms, and in the browser for one-screen and offline play.

## Goals

| What a player notices | Target | Today |
| --- | --- | --- |
| My tap does something on my screen | under 50 ms, always | waits for the host |
| Others see my move | one trip up, one trip down, plus at most 30 ms | four trips, about 240 ms |
| My connection dies quietly | noticed within 2 s, back within 3 s once there is a network | frozen for good |
| A tap is lost, doubled or counted for the wrong moment | never | possible |
| Khelo is updated while we play | a pause of at most 1 s | the game ends |
| The host leaves or their phone sleeps | the game goes on | the game stops |
| Banner, sound and movement on one device | start in the same frame | separate messages |

**Not goals:** accounts, matchmaking with strangers, choosing a cloud provider now, changing any rule or the look.

**It has failed if** any mode feels lesser than another, or if two ways of running a game live side by side after the release.

## Approaches

| Approach | For | Against |
| --- | --- | --- |
| **Server runs the game (chosen)** | Two trips instead of four. Nobody's phone matters more. Secrets stay on the server. The normal way to grow in a cloud | The rules of 8 games must be separated from their screens |
| Phones connect directly, one phone runs the game | Shortest path between two phones | The host's phone stays the weak point, some mobile networks block it, and it can't grow or survive an update |
| Same design, faster server (Rust) | None a player would notice | The server uses 1.5% of one core. The rules would exist twice, in two languages, and drift apart |

The owner turned down the second approach as a bandage on 26 December.

## The parts

```
phone, tablet, TV, laptop
  screen of the game      draws the state, plays each step
  client engine           predicts my own move, keeps order, resumes
        |  one WebSocket
any server
  gateway                 holds the connection, finds the room
  room                    runs the rules, the clock and the CPU players
        |
  shared store (Valkey)   who runs which room, and each room's latest state
```

### 1. Rules without a screen

Every game gets one module with no DOM, no timers and no clock of its own:

```js
export const engine = {
  version,                          // changes when saved states change shape
  setup({ players, level, rules, random }),   // returns the state
  act(state, seat, action, tools),  // checks and applies; returns false if not allowed
  next(state),                      // what happens by itself: { at, seat, kind } or null
  advance(state, due, tools),       // a CPU move, a timer that ran out, the next round
  view(state, seat),                // only what that seat may see
  foretell(view, seat, action)      // the sure result of my own tap, or null
};
```

- `tools` gives `random`, `now` and `step()`. A **step** is one thing to show: a roll, a walk, a card, with its banner and sound inside. Movement, banner and sound can't drift apart, because they are one message.
- The same inputs always give the same result, so a whole game can be replayed in a test.
- 14 kit games already keep their rules free of the screen. Ludo, Snakes & Ladders, Business, Chess, Party Chess, Word Tiles, Chinese Checkers and Connect 4 need theirs taken out.

### 2. The room

- One server owns a room at a time and handles its actions one by one. No races.
- Every accepted action gets the next number. The new state is stored **before** anyone is told.
- An action carries its own number and the moment it was meant for. A repeat is answered but not played again. A tap meant for an earlier moment is refused.
- The host is a role, not a machine: they pick the game and settings. If they leave, the role passes to the next player and comes back when they return.
- The big screen is a window like any other. Reloading it changes nothing.
- CPU players think in worker threads, so a hard Connect 4 move (1.2 s of thinking) never delays another room.
- A player who drops keeps their seat. The others see it calmly. The host can let a CPU play, as now.

### 3. The connection

- Both sides say something at least every second during a game. After 1.5 s of silence the device opens a second connection next to the first and moves over.
- Coming back to the app, or changing from Wi-Fi to mobile data, checks the line at once.
- On resuming, a device says the last number it saw and gets only what it missed, or the latest state if that is shorter. Unanswered taps are sent again.
- Messages are small: a step and its number, not the whole state.
- A blip under a second shows nothing. After that, a small "Reconnecting" note. Never a frozen screen without a word.

### 4. What a player feels

- **My move shows at once.** Where the result is certain (a chess move, a card played, a marble hop, a line drawn) `foretell` shows it straight away. The server's answer then changes nothing on screen.
- **Chance starts at once.** The die tumbles and the card lifts on the tap; the result arrives while they are still moving. Dice and shuffles come only from the server.
- **A refused move** slides back gently, with the reason. It should be rare: only when two people act in the same instant.
- **Others' moves** play in order, one after another, at their natural pace. After a gap they play faster until level, never skipping.
- **Emojis and reactions** show on my screen at once and never wait behind a move.
- **Timers** follow the server's clock, corrected on each device, so every match burns down together.
- **One-screen and offline play** use the same engine inside the browser. One code path, one feel, in every mode.

### 5. Growing sideways

- Any server can take any connection. If the room lives elsewhere, the gateway passes messages through the store's channels. No sticky sessions.
- The owner of a room holds a short lease (3 s, renewed every second) with a number that only goes up. A server that lost its lease can't write any more, so two servers can never both run a room.
- **Planned stop:** the server hands its rooms over and tells devices to move. **Crash:** another server takes over when the lease ends, from the last stored state.
- A room remembers its engine version. If an update changes a game's state, running games finish on the old server, for up to an hour.
- Valkey is optional. Without it one server keeps rooms in memory, as today, for development and tiny setups.
- The page itself is static files, ready for a CDN later.
- Limits, since the server now does the thinking: messages per device, rooms per address, CPU thinking per room.
- `/metrics` reports rooms, connections, delay, resumes and refused taps. Scale on rooms and connections.

## Where it runs

It runs in the homelab unchanged, with one or two copies and a small Valkey. More copies on one machine won't make play faster or survive that machine failing. They do let updates happen mid-game.

**What code can't fix:** the homelab is reached through Cloudflare, which sends some Indian providers through Singapore or Marseille, and the Marseille address often fails. My own moves will still feel instant, but others' moves can't beat the route. A server in an Indian cloud region removes the detour. That choice is the owner's, later.

## How it gets built

All on the branch `online-engine`. Nothing reaches `main` until every game has moved, so there is never a mix of old and new.

1. **Test bench.** A simulated bad network (delay, uneven delay, silent cuts, a server that dies) and the targets above as tests that fail today.
2. **Core.** Rooms, connection, client engine, one-screen play on the same engine.
3. **Pilots: Connect 4, Ludo and Colour Clash.** A certain move, a chance move and hidden cards. The owner plays these on real phones and approves the feel before the rest.
4. **The other 19 games**, the kit games first.
5. **Lobby, host role, big screen and remotes** on the new engine. The old online code is deleted.
6. **Several servers:** Valkey, handing over, updates during a game.
7. **Full check**, then 4.0.0.

## How we know it works

- Every engine plays thousands of random games in Node. No crash, no illegal state, every game ends, and a replay gives the same result.
- `view()` is checked for every game: no other player's secret ever leaves the server.
- The bad network test plays every game and counts lost, doubled and out-of-order steps. The answer must be zero.
- Servers are stopped and killed in the middle of games.
- `same_feel.py` compares one screen, rooms and the big screen.
- A hidden connection page shows delay and drops, so a game between two cities gives numbers and not only impressions.
- All existing look and layout tests keep passing.

## Risks

| Risk | Answer |
| --- | --- |
| Taking the rules out of 8 games changes a rule by accident | Record games on the old code first; the new engine must give the same results |
| A prediction shows something the server refuses | Only predict what is certain, and check it with the same rules |
| The branch lives long while `main` gets fixes | Merge `main` into it at every step |
| CPU players use up the server | Worker threads, a time budget per move and a limit per room |
| The model is not the real thing | It proved numbering, resuming and takeover with the measured delay. The pilots prove the rest |

## What the model showed

Same delay as measured on the real route: a move reached the other player after 123 ms. After a silent cut, play was back in 1.8 to 2.2 s. After replacing the server, in 0.4 s. 120 moves with every tap sent twice were each played once, in order. It used a stand-in for Valkey and one simple game.
