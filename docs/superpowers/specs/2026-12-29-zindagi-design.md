# Zindagi: a board game about an Indian life

Asked for on 29 December 2026: the classic board game about life, in the edition with career, college career, house, pet and action cards, but as an Indian life. The way of playing is that edition's (checked against published rules). The name, road, cards, words and drawings are ours: never use the original's name, board or texts.

## Rules

- 2 to 6 players, computer players too. Everyone starts with ₹2 lakh and an empty car.
- **Start:** college (pays ₹1 lakh, better careers at graduation) or work (pick one of two careers now).
- **A turn:** spin the wheel (1 to 10) and drive. At a stop sign you stop, even with moves left, do what it says, and spin again.
- **Payday:** passing pays your salary, landing pays ₹1 lakh more.
- **Your number:** every career has a number. When somebody else spins it, the bank pays you ₹20,000.
- **Stops:** graduation, wedding (odd: everyone gives ₹50,000, even: ₹1 lakh), night school (₹1 lakh for a new career, or drive on), family road or free road, babies (spin 1 to 3 none, 4 to 6 one, 7 or 8 twins, 9 or 10 triplets), risky or safe road, retirement.
- **Squares:** action card, house (buy one of two, sell, or nothing), pet, baby, twins, lucky wheel, and little stories that cost or pay.
- **Lucky wheel:** the one who landed there picks two numbers, everyone else is given one. It spins until a number wins ₹2 lakh. (In the original everybody picks. Being dealt one keeps online games moving.)
- **Loans:** when money runs out the bank lends ₹50,000 at a time. At the end every loan costs ₹60,000.
- **Retirement:** ₹4, 3, 2 and 1 lakh in order of arrival, then ₹50,000 and nothing.
- **Final count:** houses are sold (odd or even decides the price), ₹1 lakh for each action card and pet, ₹50,000 for each child, minus loans. The richest wins.

## How it looks

- One winding road through a flat, matchbox-coloured country: sea, hills, lake, city. Squares carry a picture, never small text. Pictures are drawings from OpenMoji (CC BY-SA 4.0), flat with an ink outline, in Khelo's own colours (`tools/zindagi_pictures.py`). Until 5.4.0 they were Microsoft's Fluent Emoji: shiny, and out of place.
- Cars seen from above, with a peg for everyone in the family.
- A big screen shows the whole road and the wheel. A small screen follows the car that moves. A tap shows the whole road, another goes back.
- The wheel, the cards to pick and the wallet are widgets, so the panel on one screen and a remote show the same.

## Code

`web/games/zindagi/`: `road.js` (squares and where they lie), `texts.js` (every card and story), `engine.js` (rules), `cpu.js`, `scenery.js` (drawings), `zindagi.js` (the table). A kit game with `drawCenter`. Widgets `wheel` and `offers` in `shared/remote.js`.
