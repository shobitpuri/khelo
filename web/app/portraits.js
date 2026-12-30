/* Animals and characters, drawn like the labels: thick ink, flat colours, one big shape. Each has its own label colour. */

const INK = 'var(--art-ink)';
const PAPER = 'var(--art-paper)';
const RED = 'var(--art-red)';
const TEAL = 'var(--art-teal)';
const NAVY = 'var(--art-navy)';
const RANI = 'var(--art-rani)';
const GOLD = 'var(--art-gold)';
const ORANGE = 'var(--art-orange)';
const GREEN = 'var(--art-green)';
const BROWN = 'var(--art-brown)';
const GREY = 'var(--art-grey)';
const PINK = 'var(--art-pink)';
const [FAIR, WHEAT, DARK] = ['var(--art-skin-1)', 'var(--art-skin-2)', 'var(--art-skin-3)'];

const LINE = `stroke="${INK}" stroke-width="3.6" stroke-linejoin="round" stroke-linecap="round"`;

const shape = (d, fill) => `<path d="${d}" fill="${fill}" ${LINE}/>`;
const line = (d, width = 3.6, colour = INK) => `<path d="${d}" fill="none" stroke="${colour}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"/>`;
const ink = (d, fill = INK) => `<path d="${d}" fill="${fill}"/>`;
const round = (x, y, rx, fill, ry = rx, turn = 0) => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${fill}" ${LINE}${turn ? ` transform="rotate(${turn} ${x} ${y})"` : ''}/>`;
const spot = (x, y, r, fill = INK) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}"/>`;
const smaller = (part, scale) => `<g transform="translate(${60 - 60 * scale} ${121 - 121 * scale}) scale(${scale})">${part}</g>`;
const both = half => `${half}<g transform="translate(120 0) scale(-1 1)">${half}</g>`;

/* An eye with a glint, so nobody stares. */
const eye = (x, y, r = 5) => spot(x, y, r) + spot(x + r * 0.35, y - r * 0.35, r * 0.34, PAPER);
const eyes = (apart, y, r) => eye(60 - apart, y, r) + eye(60 + apart, y, r);

/* ---------- animals ---------- */

const catMouth = y => line(`M60 ${y}v5c-2 6-10 6-12 1M60 ${y + 5}c2 6 10 6 12 1`, 3.2);

const ANIMALS = {
  tiger: ['teal', both(round(31, 35, 13, ORANGE) + spot(31, 35, 5.5, PINK))
    + shape('M60 24c28 0 44 16 44 41 0 24-18 41-44 41S16 89 16 65c0-25 16-41 44-41Z', ORANGE)
    + both(ink('M18 58l17 4-18 5ZM20 74l16-1-12 9ZM42 28l3 15 6-3-2-14Z')) + ink('M56 25h8l-4 20Z')
    + both(round(47, 84, 14, PAPER, 12)) + ink('M45 75h30v17H45Z', PAPER)
    + eyes(18, 60, 5.6) + shape('M52 72h16l-8 9Z', PINK) + catMouth(82)],
  lion: ['rani', Array.from({ length: 12 }, (_, k) => round(60 + 38 * Math.cos(k * Math.PI / 6), 60 + 38 * Math.sin(k * Math.PI / 6), 14, BROWN)).join('')
    + spot(60, 60, 40, BROWN) + both(round(36, 34, 9, GOLD))
    + shape('M60 30c20 0 32 12 32 31 0 20-14 33-32 33S28 81 28 61c0-19 12-31 32-31Z', GOLD)
    + both(round(50, 78, 11, PAPER, 9)) + ink('M49 71h22v13H49Z', PAPER)
    + eyes(14, 58, 5) + shape('M52 67h16l-8 9Z', INK) + catMouth(76)],
  elephant: ['gold', both(shape('M40 34C22 22 4 34 6 58c1 20 14 32 30 28Z', GREY) + shape('M33 43c-10-5-18 2-17 16 1 11 8 17 15 15Z', PINK))
    + shape('M60 18c20 0 31 13 31 33 0 14-5 22-13 27-3 13-2 22 3 25 3 1 4-3 8-2 6 2 4 12-6 13-17 2-24-10-24-27C41 82 29 70 29 51c0-20 11-33 31-33Z', GREY)
    + line('M61 88c4 1 9 0 13-2M64 98c3 0 7-1 10-3', 3)
    + both(shape('M43 80c-1 8-4 12-9 13 6 5 15 2 17-9Z', PAPER))
    + shape('M36 32c12-17 36-17 48 0-8 2-16 9-24 24-8-15-16-22-24-24Z', RED) + line('M45 30c10-7 20-7 30 0', 3, GOLD) + round(60, 38, 4.5, GOLD)
    + eyes(17, 62, 4.8)],
  peacock: ['gold', smaller([-78, -52, -26, 0, 26, 52, 78].map(turn => `<g transform="rotate(${turn} 60 92)">${round(60, 32, 13, GREEN, 28)}${round(60, 22, 8.5, GOLD, 10)}${spot(60, 23, 5.4, NAVY)}</g>`).join('')
    + shape('M46 60c0 16-16 26-18 64h64c-2-38-18-48-18-64Z', NAVY)
    + line('M60 38V25M53 39l-6-11M67 39l6-11') + spot(60, 22, 3.8, TEAL) + spot(46, 26, 3.8, TEAL) + spot(74, 26, 3.8, TEAL)
    + round(60, 54, 17, NAVY) + both(round(52, 51, 5.6, PAPER)) + spot(53, 51.5, 3) + spot(67, 51.5, 3) + shape('M54 59h12l-6 11Z', GOLD)
    + line('M46 88c5 5 9 5 14 0 5 5 9 5 14 0M39 102c5 5 9 5 14 0 5 5 9 5 14 0 5 5 9 5 14 0', 3.2, TEAL), 0.9)],
  parrot: ['red', shape('M60 14c28 0 38 20 38 46 0 24 8 40 14 64H8c6-24 14-40 14-64 0-26 10-46 38-46Z', GREEN)
    + shape('M14 100c28 10 64 10 92 0l6 24H8Z', GOLD) + shape('M52 15c-2-9 4-12 10-9-2 4 0 6 6 7Z', GREEN)
    + both(round(37, 52, 13, PAPER)) + eye(39, 53, 6) + eye(81, 53, 6)
    + shape('M60 46c13 0 18 9 16 20-2 9-10 13-14 24-9-7-17-14-18-24-1-11 3-20 16-20Z', RED) + line('M45 68c9 5 21 5 30 0', 3)
    + spot(54, 56, 2) + spot(66, 56, 2)],
  owl: ['leaf', both(shape('M26 14c14 2 22 8 26 16L28 42Z', BROWN)) + shape('M60 22c30 0 42 18 42 46 0 26-16 42-42 42S18 94 18 68c0-28 12-46 42-46Z', BROWN)
    + shape('M60 66c18 0 26 12 24 26-2 10-12 18-24 18s-22-8-24-18c-2-14 6-26 24-26Z', PAPER) + line('M44 90c4 4 8 4 11 0 3 4 7 4 10 0 3 4 7 4 11 0M50 100c3 4 7 4 10 0 3 4 7 4 10 0', 3)
    + both(round(41, 54, 18, PAPER) + round(41, 54, 10, GOLD)) + eye(42, 54, 5.6) + eye(78, 54, 5.6) + shape('M53 62h14l-7 14Z', ORANGE)],
  cat: ['rani', both(shape('M22 52 20 14l30 16Z', GOLD) + ink('M27 40 26 25l12 7Z', PINK))
    + shape('M60 26c28 0 43 15 43 40 0 24-17 40-43 40S17 90 17 66c0-25 15-40 43-40Z', GOLD)
    + ink('M55 27h10l-1 14h-8ZM41 30l7-2 2 11-5 2ZM79 30l-7-2-2 11 5 2Z', ORANGE)
    + eyes(18, 62, 6) + shape('M54 73h12l-6 7Z', RED) + catMouth(80) + both(line('M8 70l20 3M10 86l18-4', 3))],
  dog: ['teal', shape('M60 18c26 0 38 18 38 46s-14 44-38 44-38-16-38-44 12-46 38-46Z', PAPER)
    + ink('M62 20c20 1 33 17 34 40-1 11-8 16-17 16-14 0-20-24-17-56Z', BROWN) + shape('M60 18c26 0 38 18 38 46s-14 44-38 44-38-16-38-44 12-46 38-46Z', 'none')
    + both(shape('M36 24C20 20 8 34 8 56c0 16 8 26 16 24 8-3 8-16 8-30Z', BROWN))
    + eyes(16, 56, 5.6) + shape('M54 90h12v11c0 9-12 9-12 0Z', RED) + shape('M48 70c4-5 20-5 24 0 0 6-6 11-12 11s-12-5-12-11Z', INK) + line('M60 80v7c-3 6-13 5-15-1M60 87c3 6 13 5 15-1')],
  rabbit: ['red', both(shape('M38 46C24 30 22 4 34 4c12-1 20 20 20 38Z', PAPER) + ink('M40 38C32 26 30 12 35 12c6 0 11 14 12 26Z', PINK))
    + shape('M60 34c26 0 40 14 40 37 0 22-16 37-40 37S20 93 20 71c0-23 14-37 40-37Z', PAPER)
    + eyes(18, 66, 5.6) + both(spot(32, 81, 6, PINK)) + shape('M53 77h14l-7 8Z', RANI) + shape('M52 92h16v9c0 3-16 3-16 0Z', PAPER) + line('M60 85v16M60 86c-2 7-12 7-14 1M60 86c2 7 12 7 14 1')],
  cow: ['leaf', both(shape('M34 34C18 32 16 18 22 8c4 10 12 14 24 16Z', GOLD) + shape('M30 46C14 36 4 42 6 50c4 10 16 12 26 8Z', PAPER) + ink('M26 49c-8-4-14-3-14 0 3 5 10 6 16 5Z', PINK))
    + shape('M60 22c22 0 34 12 34 30 0 14-4 24-8 32H34c-4-8-8-18-8-32 0-18 12-30 34-30Z', PAPER)
    + ink('M62 24c18 1 30 12 30 28 0 8-1 14-3 19-16 0-28-18-27-47Z', BROWN) + shape('M60 22c22 0 34 12 34 30 0 14-4 24-8 32H34c-4-8-8-18-8-32 0-18 12-30 34-30Z', 'none')
    + shape('M60 72c22 0 32 8 32 19s-12 18-32 18-32-7-32-18 10-19 32-19Z', PINK) + both(round(46, 88, 4, INK, 5)) + line('M50 101c6 3 14 3 20 0')
    + eyes(18, 56, 5.4) + round(60, 40, 5, RED)],
  monkey: ['gold', both(round(20, 60, 13, BROWN) + round(20, 60, 6.5, FAIR)) + shape('M60 16c26 0 40 16 40 44 0 30-16 48-40 48S20 90 20 60c0-28 14-44 40-44Z', BROWN)
    + shape('M60 44c4-9 30-12 30 12 0 8-3 12-5 16 5 16-8 28-25 28S30 88 35 72c-2-4-5-8-5-16 0-24 26-21 30-12Z', FAIR)
    + eyes(14, 57, 5.4) + spot(56, 71, 2.2) + spot(64, 71, 2.2) + line('M44 81c8 10 24 10 32 0') + shape('M52 17c-2-8 4-13 12-11-3 4 0 7 6 8Z', BROWN)],
  panda: ['rani', both(round(28, 30, 14, INK)) + shape('M60 22c28 0 44 16 44 42 0 25-18 43-44 43S16 89 16 64c0-26 16-42 44-42Z', PAPER)
    + both(`<ellipse cx="40" cy="60" rx="12" ry="15" fill="${INK}" transform="rotate(28 40 60)"/>`) + spot(43, 58, 6, PAPER) + spot(77, 58, 6, PAPER) + spot(43.5, 58.5, 3.4) + spot(76.5, 58.5, 3.4)
    + shape('M52 75h16l-8 8Z', INK) + catMouth(82) + both(spot(30, 82, 6, PINK))],
  fox: ['navy', both(shape('M20 58 14 12l36 18Z', ORANGE) + ink('M26 42 23 25l14 8Z')) + shape('M60 28c26 0 46 14 46 32 0 20-26 48-46 48S14 80 14 60c0-18 20-32 46-32Z', ORANGE)
    + both(ink('M16 66c14-6 30 0 44 24v16C44 106 20 84 16 66Z', PAPER)) + shape('M60 28c26 0 46 14 46 32 0 20-26 48-46 48S14 80 14 60c0-18 20-32 46-32Z', 'none')
    + eyes(19, 63, 5.4) + round(60, 97, 8, INK, 6)],
  frog: ['red', both(round(34, 34, 17, GREEN) + round(34, 33, 10, PAPER)) + eye(36, 34, 5.6) + eye(84, 34, 5.6)
    + shape('M60 40c32 0 48 14 48 34 0 21-20 34-48 34S12 95 12 74c0-20 16-34 48-34Z', GREEN) + ink('M24 78c10 28 62 28 72 0-10 6-62 6-72 0Z', PAPER) + line('M22 74c14 8 62 8 76 0')
    + both(spot(54, 58, 2.4) + spot(27, 66, 5, PINK))],
  bear: ['teal', both(round(28, 32, 14, BROWN) + spot(28, 32, 6.5, FAIR)) + shape('M60 22c28 0 43 17 43 43 0 25-17 42-43 42S17 90 17 65c0-26 15-43 43-43Z', BROWN)
    + round(60, 82, 21, FAIR, 17) + eyes(19, 58, 5.6) + shape('M50 73c3-4 17-4 20 0 0 6-5 10-10 10s-10-4-10-10Z', INK) + line('M60 83v4c-2 5-8 5-10 1M60 87c2 5 8 5 10 1')],
  fish: ['navy', shape('M84 60c10-16 20-22 28-22-4 14-4 30 0 44-8 0-18-6-28-22Z', ORANGE) + shape('M42 30c10-16 30-14 36-8-2 8-2 12 0 18Z', ORANGE) + shape('M50 88c4 14 18 16 26 12-2-6-2-10-2-16Z', ORANGE)
    + shape('M8 62c8-22 26-34 46-34s36 12 42 32c-6 20-22 34-42 34S16 84 8 62Z', ORANGE)
    + shape('M44 29c-8 20-8 44 0 64 6 2 12 2 18 0-8-20-8-44 0-64-6-2-12-1-18 0Z', PAPER) + shape('M80 39c-5 14-5 28 0 43l8-8c-3-9-3-18 0-27Z', PAPER)
    + round(27, 54, 7.5, PAPER) + eye(27, 54, 4.4) + line('M12 70c5 3 10 3 14 0')],
  turtle: ['gold', both(shape('M34 90c-10 2-18 10-14 16 6 4 18 0 24-8Z', GREEN)) + shape('M52 100l8 14 8-14Z', GREEN) + both(shape('M28 56C16 50 6 54 8 62c4 8 14 10 22 6Z', GREEN))
    + round(60, 27, 22, GREEN, 21) + both(round(51, 23, 6.4, PAPER)) + spot(52, 23.5, 3.4) + spot(68, 23.5, 3.4) + line('M52 36c5 4 11 4 16 0', 3.2)
    + shape('M60 40c22 0 34 14 34 33 0 18-14 31-34 31S26 91 26 73c0-19 12-33 34-33Z', BROWN) + shape('M60 54l14 9v16l-14 9-14-9V63Z', GOLD) + line('M60 54V41M74 63l13-8M74 79l14 9M60 88v16M46 79l-14 9M46 63l-13-8')],
  rooster: ['teal', shape('M44 30C36 14 46 8 52 16c0-12 14-14 16-2 8-8 18 0 8 16Z', RED) + shape('M60 24c20 0 30 14 30 32 0 16 9 32 17 68H13c8-36 17-52 17-68 0-18 10-32 30-32Z', PAPER)
    + ink('M20 97l13 8 9-10 9 12 9-12 9 12 9-12 9 10 13-8 7 27H13Z', GOLD) + line('M20 97l13 8 9-10 9 12 9-12 9 12 9-12 9 10 13-8') + shape('M60 24c20 0 30 14 30 32 0 16 9 32 17 68H13c8-36 17-52 17-68 0-18 10-32 30-32Z', 'none')
    + both(shape('M52 72c-8 2-10 16-2 19 7 1 10-8 10-17Z', RED)) + shape('M44 60c8-7 24-7 32 0-6 9-11 13-16 16-5-3-10-7-16-16Z', ORANGE) + line('M44 61c10 4 22 4 32 0', 3) + eyes(16, 48, 5)]
};

/* ---------- characters ---------- */

const bust = (skin, clothes) => shape('M10 122c1-24 18-33 50-33s49 9 50 33Z', clothes) + shape('M49 76h22v15c0 8-22 8-22 0Z', skin);
const head = skin => both(round(35, 57, 6, skin, 7)) + shape('M60 24c17 0 26 12 26 30 0 19-11 32-26 32S34 73 34 54c0-18 9-30 26-30Z', skin);
const brows = (y = 45) => both(line(`M44 ${y}c3-3 8-3 11-1`, 3));
const nose = line('M60 58c-3 5-2 7 2 7', 2.8);
const smile = line('M50 71c5 6 15 6 20 0', 3.4);
const grin = shape('M48 69h24c0 14-24 14-24 0Z', PAPER);
const face = (mouth = smile, y = 55) => eyes(11, y, 4) + brows(y - 10) + nose + mouth;
const cheeks = both(spot(42, 66, 4.6, PINK));
const moustache = (fill, d = 'M60 65c-5-5-18-4-24 5 8 5 19 5 24-1Z') => both(shape(d, fill));

const CHARACTERS = {
  nani: ['rani', round(60, 17, 14, GREY, 12) + bust(WHEAT, GOLD) + shape('M10 122c1-24 18-33 38-33l30 33Z', TEAL) + line('M44 91l28 31', 3.6, GOLD) + head(WHEAT)
    + shape('M34 54c-4-24 8-36 26-36s30 12 26 36c-4-12-12-22-26-26-14 4-22 14-26 26Z', GREY) + face(line('M50 73c5 5 15 5 20 0', 3.4)) + both(round(48, 55, 9.5, 'none')) + line('M57 54c2-1 4-1 6 0', 3) + spot(60, 38, 3.4, RED) + both(spot(35, 68, 3.6, GOLD))],
  dada: ['leaf', bust(WHEAT, PAPER) + line('M60 97v20M52 104h.1M52 113h.1') + head(WHEAT) + face('') + shape('M36 66c0 26 12 34 24 34s24-8 24-34c-6 8-14 10-24 10s-18-2-24-10Z', PAPER) + moustache(PAPER)
    + shape('M29 46C22 22 38 8 60 8s38 14 31 38c-10-8-20-12-31-12s-21 4-31 12Z', RED) + line('M32 32c16-12 40-16 54-10M38 20c12-7 28-9 40-5M44 38c-4-12 4-22 16-29', 3) + round(60, 30, 5.5, GOLD)],
  meera: ['teal', both(shape('M32 58c-12 4-14 12-8 18-6 6-6 14 2 18 8 0 12-8 8-14 6-6 4-14-2-22Z', INK) ) + bust(DARK, GOLD) + both(shape('M22 92c-10-6-16-2-14 6 6 0 10 0 14-2 2 6 6 10 12 10 2-8-4-14-12-14Z', RED)) + head(DARK)
    + shape('M33 56c-4-26 8-36 27-36s31 10 27 36c-3-10-8-18-13-20-8 4-20 5-28 0-5 2-10 10-13 20Z', INK) + line('M60 21v13', 2.4, DARK) + face(grin) + cheeks],
  kabir: ['gold', bust(FAIR, TEAL) + head(FAIR) + shape('M34 54c-2-10 0-16 4-20h44c4 4 6 10 4 20-3-6-5-10-9-12H43c-4 2-6 6-9 12Z', BROWN) + face(grin)
    + shape('M32 36c0-18 12-26 28-26s28 8 28 26Z', RED) + shape('M34 36c14-6 52-8 70 4 2 4-2 7-8 6-18-6-40-6-60-2Z', RED) + line('M60 10v14', 3) + round(60, 10, 3.4, GOLD) + both(spot(42, 66, 1.6, BROWN) + spot(46, 69, 1.6, BROWN))],
  cricketer: ['leaf', bust(WHEAT, NAVY) + line('M44 92l16 14 16-14', 4, ORANGE) + head(WHEAT) + face() + shape('M30 50C26 24 40 10 60 10s34 14 30 40H78c-6-6-30-6-36 0Z', NAVY) + shape('M34 46c14-8 38-8 52 0l4 7c-18-6-42-6-60 0Z', NAVY) + round(60, 28, 6, ORANGE)
    + line('M31 62c18 7 40 7 58 0M32 74c16 8 40 8 56 0M31 52v24M89 52v24', 3.2, PAPER) + line('M29 52v26M91 52v26', 2.4)],
  astronaut: ['navy', shape('M8 122c0-26 18-36 52-36s52 10 52 36Z', PAPER) + shape('M44 100h32v14H44Z', TEAL) + spot(52, 107, 3, RED) + spot(62, 107, 3, GOLD) + both(shape('M20 44h-8v24h8Z', RED)) + round(60, 52, 43, PAPER)
    + shape('M60 22c22 0 32 12 32 30S82 82 60 82 28 70 28 52s10-30 32-30Z', NAVY) + shape('M60 30c13 0 20 9 20 22 0 14-8 24-20 24s-20-10-20-24c0-13 7-22 20-22Z', DARK) + shape('M40 50c0-14 8-21 20-21s20 7 20 21c-6-9-14-12-20-12s-14 3-20 12Z', INK)
    + eyes(8, 55, 3.6) + line('M52 65c4 5 12 5 16 0', 3) + line('M78 30c5 3 8 7 9 12', 3.6, PAPER)],
  pirate: ['red', smaller(bust(WHEAT, PAPER) + line('M20 108h80M28 98h64', 5, NAVY) + shape('M10 122c1-24 18-33 50-33s49 9 50 33Z', 'none') + head(WHEAT) + shape('M34 60c0 28 12 36 26 36s26-8 26-36c-5 8-8 6-14 6H48c-6 0-9 2-14-6Z', BROWN) + eye(49, 54, 4) + line('M44 45c3-3 8-3 11-1', 3) + nose + shape('M50 74h20c0 9-20 9-20 0Z', PAPER)
    + round(72, 54, 8, INK) + line('M34 44l50 14', 3) + shape('M8 40C20 40 30 12 60 12s40 28 52 28c-8 12-90 12-104 0Z', INK) + line('M14 41c24 7 68 7 92 0', 2.6, GOLD) + spot(60, 25, 7, PAPER) + spot(57.5, 24.5, 1.8) + spot(62.5, 24.5, 1.8) + line('M53 36l14-5M53 31l14 5', 3, PAPER) + round(33, 68, 4, GOLD), 0.96)],
  raja: ['navy', smaller(bust(WHEAT, RED) + shape('M40 89h40l-20 24Z', GOLD) + head(WHEAT) + face('') + line('M54 76c4 3 8 3 12 0', 3) + moustache(INK, 'M60 66c-6-5-14-1-20 0-6 0-9-3-8-8-7 7-2 16 8 16 9 0 16-2 20-7Z') + shape('M32 42 24 10l20 14L60 4l16 20 20-14-8 32c-16-6-40-6-56 0Z', GOLD) + line('M33 36c16-6 38-6 54 0', 3)
    + round(60, 24, 5, RED) + round(24, 10, 4, PAPER) + round(96, 10, 4, PAPER) + round(60, 5, 4, PAPER), 0.96)],
  rani: ['gold', smaller(shape('M60 12C32 12 24 34 24 62c0 20-4 30-8 38h88c-4-8-8-18-8-38 0-28-8-50-36-50Z', INK) + bust(DARK, RANI) + line('M42 92c4 12 32 12 36 0', 4.4, GOLD) + round(60, 104, 5, TEAL) + head(DARK) + shape('M34 52c-2-22 10-32 26-32s28 10 26 32c-6-14-16-22-26-22s-20 8-26 22Z', INK) + face(shape('M50 70c5-3 15-3 20 0-4 8-16 8-20 0Z', RED))
    + line('M60 20v14', 3, GOLD) + round(60, 37, 4.4, RED) + both(round(34, 68, 4, GOLD) + shape('M34 72l-5 9h10Z', GOLD)) + shape('M38 20 34 4l14 8L60 0l12 12 14-8-4 16c-12-6-32-6-44 0Z', TEAL), 0.93)],
  wizard: ['rani', smaller(bust(FAIR, NAVY) + head(FAIR) + face('') + shape('M34 62c-2 34 14 54 26 58 12-4 28-24 26-58-6 8-14 10-26 10s-20-2-26-10Z', PAPER) + line('M50 92c2 8 6 14 10 18M70 90c-1 6-3 10-6 14', 3) + moustache(PAPER) + shape('M14 44c10-10 22-10 28-12L70-2l10 32c8 4 18 6 26 14-22 10-70 10-92 0Z', NAVY) + shape('M41 33c12 4 28 3 39-2l2 9c-14 5-32 6-44 2Z', GOLD)
    + ink('M62 8l2 5 5 1-4 3 1 6-4-3-5 3 2-6-4-3 5-1Z', GOLD) + spot(25, 42, 2.4, GOLD) + spot(95, 41, 2.4, GOLD), 0.94)],
  ninja: ['red', shape('M92 32c12-8 20-4 22 4-6 0-8 2-10 6 4 2 6 6 4 12-8 0-16-6-18-14Z', GOLD) + shape('M10 122c1-24 18-33 50-33s49 9 50 33Z', INK) + shape('M60 14c24 0 34 16 34 40 0 26-14 40-34 40S26 80 26 54c0-24 10-40 34-40Z', INK)
    + shape('M32 48c16-6 40-6 56 0 2 6 2 12-1 18-16-6-38-6-54 0-3-6-3-12-1-18Z', WHEAT) + eyes(13, 56, 4.8) + both(line('M38 47l14 4', 3.4)) + shape('M27 38c18-8 48-8 66 0l-1 9c-18-7-46-7-64 0Z', GOLD) + line('M40 98l20 16 20-16', 3, GREY)],
  chef: ['teal', smaller(bust(FAIR, PAPER) + shape('M44 90l16 12 16-12 4 8-20 14-20-14Z', RED) + head(FAIR) + face('') + cheeks + line('M53 77c4 4 10 4 14 0', 3) + moustache(INK) + shape('M36 42c-4-6-4-10-2-14-16-2-16-22 2-22 4-10 20-10 24-3 6-7 20-6 24 3 18 0 18 20 2 22 2 4 2 8-2 14-14-5-34-5-48 0Z', PAPER) + line('M36 32c15-5 33-5 48 0M48 26V14M72 26V14', 3), 0.95)],
  detective: ['gold', bust(DARK, BROWN) + shape('M46 89l14 18 14-18-14 5Z', PAPER) + shape('M57 100h6l4 20H53Z', RED) + head(DARK) + face() + shape('M12 42c10 0 18-4 20-10 2-16 8-24 18-22 6 2 14 2 20 0 10-2 16 6 18 22 2 6 10 10 20 10-16 10-80 10-96 0Z', NAVY) + shape('M32 30c18 5 38 5 56 0l1 8c-19 6-39 6-58 0Z', GOLD)
    + line('M90 88l12 16', 7) + round(82, 76, 13, 'none') + spot(82, 76, 11, 'rgb(255 255 255/.45)')],
  robot: ['red', shape('M18 122c0-18 14-26 42-26s42 8 42 26Z', TEAL) + shape('M50 86h20v14H50Z', GREY) + line('M60 24V10') + round(60, 9, 6, GOLD) + both(shape('M24 46H12v22h12Z', GOLD)) + shape('M32 22h56c6 0 10 4 10 10v46c0 6-4 10-10 10H32c-6 0-10-4-10-10V32c0-6 4-10 10-10Z', TEAL)
    + shape('M34 34h52c3 0 4 2 4 4v18c0 3-1 4-4 4H34c-3 0-4-1-4-4V38c0-2 1-4 4-4Z', INK) + spot(46, 47, 7, GOLD) + spot(74, 47, 7, GOLD) + spot(46, 47, 3) + spot(74, 47, 3) + shape('M42 68h36v11H42Z', PAPER) + line('M51 68v11M60 68v11M69 68v11', 2.8) + both(spot(30, 80, 2.2)) + round(46, 111, 4, RED) + round(60, 111, 4, GOLD)],
  alien: ['navy', shape('M22 122c2-16 14-22 38-22s36 6 38 22Z', RANI) + shape('M52 90h16v13c0 5-16 5-16 0Z', GREEN) + both(line('M44 24C40 14 34 10 26 10') + round(25, 10, 5.5, GOLD)) + shape('M60 16c30 0 44 16 44 38 0 24-26 44-44 44S16 78 16 54c0-22 14-38 44-38Z', GREEN)
    + both(`<ellipse cx="41" cy="57" rx="11" ry="16" fill="${INK}" transform="rotate(-24 41 57)"/>`) + spot(39, 50, 4, PAPER) + spot(76, 50, 4, PAPER) + line('M50 82c6 5 14 5 20 0') + spot(57, 71, 1.8) + spot(63, 71, 1.8)],
  dj: ['leaf', round(60, 16, 13, INK, 11) + bust(WHEAT, ORANGE) + line('M48 92c2 8 22 8 24 0', 3) + head(WHEAT) + shape('M34 52c-3-22 9-31 26-31s29 9 26 31c-5-9-9-14-14-16-9 5-22 5-30 0-3 3-5 8-8 16Z', INK) + both(line('M44 56c3-4 8-4 11 0')) + nose + grin + cheeks
    + line('M31 52C28 6 92 6 89 52', 8) + line('M31 52C28 6 92 6 89 52', 2.6, RANI) + both(shape('M36 46h-8c-8 0-10 6-10 13s2 13 10 13h8Z', RANI))],
  hero: ['navy', shape('M4 122C8 92 24 82 40 88h40c16-6 32 4 36 34Z', RED) + bust(FAIR, TEAL) + shape('M60 98l12 7-4 13H52l-4-13Z', GOLD) + ink('M62 101l-7 9h5l-2 7 8-9h-5Z') + head(FAIR) + shape('M34 50c-4-22 8-32 28-32 18 0 28 12 24 32-4-6-6-9-8-10-8 0-14-4-18-10-4 8-16 10-20 10-2 2-4 5-6 10Z', INK) + shape('M34 49c12-4 18-2 26 2 8-4 14-6 26-2 1 10-4 16-13 16-6 0-10-3-13-7-3 4-7 7-13 7-9 0-14-6-13-16Z', RED)
    + both(round(48, 56, 5.5, PAPER)) + spot(49, 56, 2.8) + spot(71, 56, 2.8) + line('M51 74c5 5 13 5 18-1', 3.4)],
  ghost: ['teal', shape('M60 12c26 0 40 18 40 46v50c-6 6-12 6-18-1-7 7-14 7-22 0-8 7-15 7-22 0-6 7-12 7-18 1V58c0-28 14-46 40-46Z', PAPER) + both(round(44, 50, 7, INK, 10)) + spot(46, 46, 2.6, PAPER) + spot(78, 46, 2.6, PAPER) + shape('M44 70c8 5 24 5 32 0 0 14-6 22-16 22S44 84 44 70Z', INK) + ink('M52 84c4-5 12-5 16 0-2 4-5 6-8 6s-6-2-8-6Z', RED) + both(spot(32, 66, 6, PINK))]
};

const ALL = { ...ANIMALS, ...CHARACTERS };

export const ANIMAL_NAMES = Object.keys(ANIMALS);
export const CHARACTER_NAMES = Object.keys(CHARACTERS);
export const PORTRAITS = Object.keys(ALL);

export const colourOfPortrait = name => ALL[name][0];
export const portraitArt = name => `<svg class="art" viewBox="0 0 120 120" aria-hidden="true">${ALL[name][1]}</svg>`;
