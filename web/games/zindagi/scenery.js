import { pictureDefs, pictureSvg } from './pictures.js';
import { HEIGHT, SQUARES, WIDTH, isStop } from './road.js';
import { SQUARE_NAMES, STORIES } from './texts.js';

/* The board, drawn once: a country, a winding road, and a picture on every square. */

const HALF = 27;
const COLOURS = {
  payday: 'var(--p-green)', action: 'var(--gold)', house: 'var(--p-orange)', pet: 'var(--area-6)', baby: 'var(--area-7)', twins: 'var(--area-7)',
  lucky: 'var(--area-5)', story: 'var(--piece-paper)', risky: 'var(--area-1)'
};

/* picture, x, y, size */
const PLACES = [
  ['school', 255, 790, 96], ['mountain', 1270, 235, 78], ['pine', 1110, 215, 62], ['pine', 1165, 145, 52], ['mountain', 1430, 290, 84],
  ['palm', 60, 640, 76], ['palm', 75, 545, 62], ['beach', 65, 740, 70], ['sail', 50, 300, 64], ['whale', 45, 180, 56],
  ['tent', 900, 780, 92], ['heart', 1195, 625, 46], ['city', 1330, 610, 118], ['office', 1420, 640, 74], ['temple', 1238, 602, 76],
  ['school', 900, 595, 78], ['moon', 985, 575, 42], ['lotus', 420, 495, 44], ['boat', 330, 480, 62], ['elephant', 640, 610, 84], ['camel', 560, 660, 60],
  ['hospital', 300, 285, 82], ['heart', 235, 250, 34], ['tulip', 180, 300, 36], ['sunflower', 610, 390, 50], ['wheel', 740, 270, 108], ['fort', 860, 300, 88],
  ['peacock', 655, 325, 50], ['tea', 1085, 440, 54], ['train', 1215, 430, 60], ['stadium', 1330, 440, 70], ['tree', 450, 200, 62], ['tree', 510, 140, 74], ['tree', 80, 90, 70],
  ['sail', 1490, 960, 54], ['ship', 1390, 925, 66], ['balloon', 1130, 470, 50], ['cow', 465, 85, 54], ['goat', 330, 85, 46], ['balloon', 985, 60, 60], ['tractor', 640, 900, 66], ['sunflower', 700, 935, 48],
  ['tree', 760, 950, 62], ['tree', 990, 950, 70], ['tulip', 1080, 930, 40], ['tree', 1210, 800, 70], ['tree', 40, 850, 60], ['rocket', 1560, 430, 62], ['pine', 1555, 90, 58], ['cloud', 1290, 110, 52]
];

/* They run on past the board, for screens with another shape. */
const WATER = [
  'M-900 120H0C60 150 20 230 50 320S10 420 0 440H-900Z',
  'M250 470C300 420 420 425 455 470S430 540 360 545 215 530 250 470Z',
  'M1180 1000C1200 900 1290 850 1390 850S1560 780 1600 740H2500V2000H1180Z'
];
const HILLS = [
  'M1120-900V0C1150 60 1100 130 1140 200S1130 290 1180 380L1600 420H2500V-900Z',
  'M560 560C640 520 760 700 700 760S560 700 540 640Z'
];
const SAND = [
  'M-900 440H0C70 470 60 560 110 640S60 820 0 830H-900Z',
  'M1130 1000C1150 860 1270 810 1390 815S1550 745 1600 700H2500V740H1600C1560 780 1500 850 1390 850S1200 900 1180 1000V2000H1130Z'
];

const shape = (fill, line = 0) => d => `<path d="${d}" fill="${fill}"${line ? ` stroke="var(--ink)" stroke-width="${line}" stroke-opacity=".35"` : ''}/>`;

function land() {
  return [
    `<rect width="${WIDTH}" height="${HEIGHT}" fill="var(--area-3)"/>`,
    ...HILLS.map(shape('var(--area-9)')),
    ...SAND.map(shape('var(--area-2)')),
    ...WATER.map(shape('var(--area-5)', 3))
  ].join('');
}

/* ---------- the road ---------- */

const corner = ({ x, y, turn }, side) => [x - Math.sin(turn) * side, y + Math.cos(turn) * side].map(n => n.toFixed(1)).join(' ');

function between(a, b) {
  const turn = Math.atan2(Math.sin(a.turn) + Math.sin(b.turn), Math.cos(a.turn) + Math.cos(b.turn));
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, turn };
}

function edges(at) {
  const square = SQUARES[at];
  const before = SQUARES.find(({ next }) => next.includes(at));
  const after = SQUARES[square.next[0]];
  const end = side => ({ ...square, x: square.x + Math.cos(square.turn) * side, y: square.y + Math.sin(square.turn) * side });
  return [before && before.type !== 'start' && !square.joined ? between(before, square) : end(-HALF - 4), after ? between(square, after) : end(HALF + 4)];
}

function tile(at) {
  const square = SQUARES[at];
  const [from, to] = edges(at);
  const fill = square.risky ? COLOURS.risky : COLOURS[square.type];
  return `<path d="M${corner(from, HALF)}Q${corner(square, HALF)} ${corner(to, HALF)}L${corner(to, -HALF)}Q${corner(square, -HALF)} ${corner(from, -HALF)}Z" fill="${fill}" stroke="var(--ink)" stroke-width="3" stroke-linejoin="round"/>`;
}

function under(at) {
  const [from, to] = edges(at);
  const { x, y } = SQUARES[at];
  return `M${from.x.toFixed(1)} ${from.y.toFixed(1)}Q${x.toFixed(1)} ${y.toFixed(1)} ${to.x.toFixed(1)} ${to.y.toFixed(1)}`;
}

const artOf = ({ type, story }) => (type === 'story' ? STORIES[story].art : SQUARE_NAMES[type][1]);

/* A stop is a sign as wide as the road, and a bit more. */
function sign({ x, y, type }) {
  const points = Array.from({ length: 8 }, (_, k) => {
    const angle = Math.PI / 8 + k * Math.PI / 4;
    return `${(x + 43 * Math.cos(angle)).toFixed(1)},${(y + 43 * Math.sin(angle)).toFixed(1)}`;
  }).join(' ');
  return `<polygon points="${points}" fill="var(--red)" stroke="var(--ink)" stroke-width="4" stroke-linejoin="round"/><circle cx="${x}" cy="${y}" r="30" fill="var(--piece-paper)" stroke="var(--ink)" stroke-width="3"/>${pictureSvg(SQUARE_NAMES[type][1], x, y, 46)}`;
}

function startSign({ x, y }) {
  return `<circle cx="${x}" cy="${y}" r="52" fill="var(--gold)" stroke="var(--ink)" stroke-width="4"/>${pictureSvg('flag', x, y - 2, 60)}`;
}

export function boardSvg() {
  const road = SQUARES.map((_, at) => at).slice(1);
  const plain = road.filter(at => !isStop(at));
  const pictures = ['flag', ...PLACES.map(([art]) => art), ...road.map(at => artOf(SQUARES[at]))];
  return `<svg class="zland" viewBox="0 0 ${WIDTH} ${HEIGHT}" role="img" aria-label="The road through life">${pictureDefs(pictures)}${land()}
    <path d="${road.map(under).join('')}" fill="none" stroke="var(--ink)" stroke-opacity=".22" stroke-width="${HALF * 2 + 16}" stroke-linecap="round" transform="translate(0 7)"/>
    ${PLACES.map(([art, x, y, size]) => pictureSvg(art, x, y, size)).join('')}
    ${road.map(tile).join('')}
    ${plain.map(at => pictureSvg(artOf(SQUARES[at]), SQUARES[at].x, SQUARES[at].y, 44)).join('')}
    ${startSign(SQUARES[0])}${road.filter(isStop).map(at => sign(SQUARES[at])).join('')}</svg>`;
}
