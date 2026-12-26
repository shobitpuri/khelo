# Online play: what was measured on 26 December 2026

Read this before touching online code. The design comes next, once the owner picks an approach.

## Where the time goes

A tap crosses the internet four times: tapper, server, host's device, server, everyone. The server itself is idle (1.5% of one core).

| Path | Round trip to the server |
| --- | --- |
| Home Wi-Fi | 4 ms |
| Cloudflare, one public address (Singapore) | 91 ms, up to 179 |
| Cloudflare, the other address (Marseille) | 7 of 10 connections failed |

- With the Singapore delay, a tap shows on the other device after 210 to 245 ms.
- The tunnel from home reaches Cloudflare in India. The detour is on the players' side and depends on their provider.
- States are small: 1.5 to 6.5 KB. Bandwidth is not the problem.

## What is broken

1. A connection that dies quietly stays frozen for good (85 s measured), and the player is not told.
2. `send()` in `core.js` drops a message when the socket is not open. Nothing is numbered, confirmed or sent again.
3. A tap does not say which moment it was for. The host only checks whose turn it is, so a late or double tap can count as the next action. `askTable()` allows a second tap after 2.5 s.
4. A tap waits for the host before anything moves.
5. Every deploy or restart ends all rooms. The home line also drops for a moment every evening.
6. Rooms live in one process, so a second copy of the server would not find them.

Not explained: a test page crashed twice (`TargetClosedError: Page crashed`) and never again. Memory does not grow.
