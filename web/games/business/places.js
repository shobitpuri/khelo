/* A small picture for every square, drawn like the matchbox labels: flat colours and one ink line. */

const INK = '#1c1336';
const PAPER = '#fffdf5';
const CREAM = '#f6e3b4';
const STONE = '#e2ac5c';
const BROWN = '#a9673a';
const RED = '#cf2a1a';
const ROSE = '#e8857a';
const GOLD = '#ffb81c';
const LEAF = '#2f9447';
const TEAL = '#00857f';
const SEA = '#3fa7dd';
const PLUM = '#7b3fa0';
const RANI = '#c4156b';
const STEEL = '#aebccb';

const spread = (count, draw) => Array.from({ length: count }, (_, i) => draw(i)).join('');
const path = (d, fill, more = '') => `<path d="${d}" fill="${fill}" ${more}/>`;
const line = (d, width = 3) => path(d, 'none', `stroke-width="${width}"`);
const box = (x, y, w, h, fill, round = 0) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${round}" fill="${fill}"/>`;
const ball = (x, y, r, fill) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}"/>`;
const beam = (d, fill) => `${line(d, 8)}${path(d, 'none', `stroke="${fill}" stroke-width="3.6"`)}`;
const water = (y = 72) => path(`M3 ${y}q9.5-6 19 0t19 0 19 0 19 0 19 0 19 0V82H3Z`, SEA);
const ground = fill => box(3, 74, 114, 8, fill, 2);

function arch(x, y, w, h, fill = INK) {
  const r = w / 2;
  return path(`M${x} ${y + h}v${r - h}a${r} ${r} 0 0 1 ${w} 0v${h - r}Z`, fill);
}

function pointed(x, y, w, h, fill = INK) {
  return path(`M${x} ${y + h}v${-h * 0.55}q0-${h * 0.3} ${w / 2}-${h * 0.45}q${w / 2} ${h * 0.15} ${w / 2} ${h * 0.45}v${h * 0.55}Z`, fill);
}

function onion(x, y, w, h, fill) {
  const half = w / 2;
  return `${line(`M${x} ${y - h}v-6`)}${path(`M${x - half} ${y}C${x - w * 0.8} ${y - h * 0.6} ${x - w * 0.1} ${y - h * 0.7} ${x} ${y - h}C${x + w * 0.1} ${y - h * 0.7} ${x + w * 0.8} ${y - h * 0.6} ${x + half} ${y}Z`, fill)}`;
}

function spire(x, y, w, h, fill) {
  return `${line(`M${x} ${y - h}v-6`)}${path(`M${x - w / 2} ${y}C${x - w / 2} ${y - h * 0.6} ${x - 3} ${y - h * 0.8} ${x} ${y - h}C${x + 3} ${y - h * 0.8} ${x + w / 2} ${y - h * 0.6} ${x + w / 2} ${y}Z`, fill)}`;
}

function tower(x, w, top, fill) {
  const windows = spread(Math.floor((70 - top) / 10), i => line(`M${x + 5} ${top + 9 + i * 10}h${w - 10}`, 2.6));
  return `${box(x, top, w, 74 - top, fill)}${windows}`;
}

const PLACES = {
  /* Golghar */
  Patna: () => ground(LEAF) + path('M17 74C17 34 42 13 60 13S103 34 103 74Z', CREAM) + line('M24 60C48 60 78 48 88 32M33 40C46 38 60 30 68 16') + box(55, 7, 10, 7, GOLD, 2) + arch(52, 56, 16, 18, BROWN),

  /* Hundru Falls */
  Ranchi: () => path('M3 80V30Q14 16 34 24L44 80Z', BROWN) + path('M117 80V22Q100 8 84 20L74 80Z', BROWN) + path('M3 34Q12 12 38 24L36 32Q18 26 3 40ZM117 28Q104 4 80 20L82 28Q102 18 117 36Z', LEAF) + path('M34 24Q60 16 84 20L78 74H42Z', SEA) + line('M48 32v30M60 28v38M71 30v30', 2.6) + path('M3 82q4-14 20-10 8-10 20-3 10-10 22-1 12-9 22 1 18-6 30 13Z', PAPER),

  /* Taj-ul-Masajid */
  Bhopal: () => ground(LEAF) + box(28, 46, 64, 28, ROSE) + onion(42, 46, 17, 18, PAPER) + onion(78, 46, 17, 18, PAPER) + onion(60, 44, 24, 28, PAPER) + spread(2, i => box(11 + 88 * i, 24, 10, 50, ROSE) + line(`M${8 + 88 * i} 44h16`) + onion(16 + 88 * i, 24, 11, 12, PAPER)) + pointed(51, 48, 18, 26) + pointed(34, 56, 10, 18) + pointed(76, 56, 10, 18),

  /* Rajwada Palace */
  Indore: () => ground(LEAF) + box(30, 14, 60, 60, CREAM) + spread(3, i => box(30, 18 + 13 * i, 60, 9, BROWN) + line(`M41 ${18 + 13 * i}v9M54 ${18 + 13 * i}v9M66 ${18 + 13 * i}v9M79 ${18 + 13 * i}v9`, 2.4)) + path('M24 14L34 5H86L96 14Z', RED) + spread(2, i => box(17 + 73 * i, 30, 13, 44, CREAM) + path(`M${14 + 73 * i} 30L${23.5 + 73 * i} 19 ${33 + 73 * i} 30Z`, RED)) + arch(49, 55, 22, 19, INK),

  /* The orange city */
  Nagpur: () => ball(50, 46, 32, '#f58a1f') + line('M28 40q4-12 14-16', 3) + path('M52 15q4-13 26-11-4 16-26 11Z', LEAF) + ball(86, 58, 22, '#ffd98a') + ball(86, 58, 16, '#f58a1f') + line('M86 42v32M72 50l28 16M100 50l-28 16', 2.6),

  /* Rumi Darwaza */
  Lucknow: () => ground(LEAF) + path('M20 74V44Q22 14 60 8 98 14 100 44V74Z', STONE) + pointed(31, 18, 58, 56, CREAM) + pointed(39, 28, 42, 46, STONE) + pointed(48, 40, 24, 34, INK) + spread(2, i => box(10 + 90 * i, 34, 10, 40, STONE) + onion(15 + 90 * i, 34, 11, 12, CREAM)) + line('M60 8V3'),

  /* JK Temple */
  Kanpur: () => ground(LEAF) + spire(24, 56, 18, 24, PAPER) + spire(96, 56, 18, 24, PAPER) + spire(41, 56, 19, 34, PAPER) + spire(79, 56, 19, 34, PAPER) + spire(60, 56, 24, 46, PAPER) + box(13, 54, 94, 20, CREAM) + arch(53, 58, 14, 16, RED) + spread(4, i => arch([20, 36, 75, 91][i], 60, 9, 14, INK)),

  /* Christ Church */
  Shimla: () => path('M3 74L30 24 46 48 74 12 117 74Z', '#9cc7e0') + path('M30 24L21 41 29 38 34 43 39 38ZM74 12L61 29 70 27 76 33 84 27Z', PAPER) + box(48, 48, 48, 26, '#f7d45c') + path('M42 50L54 34H90L102 50Z', LEAF) + box(26, 32, 24, 42, '#f7d45c') + path('M23 33L38 9 53 33Z', LEAF) + arch(32, 40, 12, 14, SEA) + arch(33, 60, 10, 14, BROWN) + spread(3, i => arch(57 + 13 * i, 55, 8, 13, SEA)) + ground(PAPER),

  /* A beach */
  Goa: () => ball(88, 32, 17, GOLD) + water(54) + path('M3 82Q34 54 88 82Z', CREAM) + beam('M36 70Q38 44 52 26', '#c98a4b') + path('M52 26Q34 8 14 24 34 22 52 26ZM52 26Q32 24 24 46 40 32 52 26ZM52 26Q56 6 34 4 44 14 52 26ZM52 26Q64 4 84 14 64 16 52 26ZM52 26Q74 24 78 46 66 32 52 26Z', LEAF) + ball(50, 31, 4, BROWN) + ball(57, 31, 4, BROWN),

  /* Chinese fishing nets */
  Kochi: () => water(66) + path('M36 38Q70 78 110 34 88 48 70 46 52 48 36 38Z', PAPER) + line('M52 53Q70 44 96 50M64 60Q72 46 76 46', 2) + beam('M12 76L70 10', BROWN) + line('M70 10L36 38M70 10L110 34M70 10L62 47M70 10L88 46', 3.4) + beam('M12 34L34 52', BROWN) + box(4, 64, 30, 9, BROWN, 2),

  /* Mysore Palace */
  Mysuru: () => ground(LEAF) + box(12, 46, 96, 28, CREAM) + box(48, 28, 24, 20, CREAM) + onion(60, 28, 24, 20, GOLD) + spread(4, i => box([13, 31, 77, 95][i], 38, 12, 12, CREAM) + onion([19, 37, 83, 101][i], 38, 13, 14, RED)) + arch(52, 34, 16, 12, INK) + spread(6, i => arch([17, 31, 45, 64, 78, 92][i], 54, 11, 20, i % 2 ? BROWN : INK)),

  /* Shaniwar Wada */
  Pune: () => ground(LEAF) + box(36, 24, 48, 50, STONE) + box(42, 10, 36, 14, CREAM) + line('M51 10v14M60 10v14M69 10v14', 2.6) + path('M38 11L46 3H74L82 11Z', RED) + spread(2, i => path(`M${12 + 68 * i} 74V28h6v5h5v-5h6v5h5v-5h6V74Z`, BROWN) + line(`M${26 + 68 * i} 44v10`, 4)) + pointed(46, 32, 28, 42, INK) + pointed(51, 40, 18, 34, GOLD) + line('M60 42v32', 2.6),

  /* The diamond city */
  Surat: () => path('M32 14H88L112 38 60 80 8 38Z', '#8fd9f2') + path('M32 14L42 38H8ZM88 14L78 38H112Z', '#c9f0fb') + path('M42 38L60 14 78 38 60 80Z', PAPER) + line('M8 38H112M42 38L60 80 78 38M32 14L42 38 60 14 78 38 88 14') + line('M104 6v12M98 12h12M14 58v10M9 63h10', 3),

  /* Vineyards */
  Nashik: () => beam('M60 20Q58 10 70 4', BROWN) + path('M60 18Q34 0 16 18 22 24 18 32 34 40 60 18Z', LEAF) + line('M56 18Q38 14 26 24', 2.4) + spread(10, i => ball(...[[42, 30], [57, 28], [72, 30], [86, 32], [50, 43], [65, 43], [80, 45], [57, 56], [73, 57], [65, 70]][i], 9.5, i % 3 ? PLUM : '#9a5cc0')),

  /* Hawa Mahal */
  Jaipur: () => ground(LEAF) + path('M12 74V46H22V32H34V18H46V8Q60-2 74 8V18H86V32H98V46H108V74Z', ROSE) + line('M12 46H108M22 32H98M34 18H86', 2.6) + spread(5, i => arch(17 + 19 * i, 54, 10, 20, i === 2 ? INK : CREAM)) + spread(4, i => arch(28 + 18 * i, 35, 9, 11, CREAM)) + spread(3, i => arch(40 + 16 * i, 21, 8, 11, CREAM)) + arch(55, 8, 10, 10, CREAM),

  /* Kapaleeshwarar Temple */
  Chennai: () => ground(LEAF) + box(24, 58, 72, 16, CREAM) + spread(4, i => path(`M${28 + 6 * i} ${58 - 11 * i}l4-11h${56 - 12 * i}l4 11Z`, [ROSE, SEA, GOLD, TEAL][i]) + spread(5 - i, k => line(`M${40 + 6 * i + 10 * k} ${54 - 11 * i}v-3`, 4))) + path('M44 14Q46 3 60 3T76 14Z', RED) + arch(51, 54, 18, 20, INK),

  /* Howrah Bridge */
  Kolkata: () => water(68) + line('M20 56V40M28 56V30M44 56V32M52 56V38M60 56V40M68 56V38M76 56V32M92 56V30M100 56V40', 2.6) + beam('M4 56L36 16Q60 48 84 16L116 56', STEEL) + beam('M36 74V12M84 74V12', STEEL) + box(2, 54, 116, 8, RED),

  /* The city of lakes */
  Thane: () => ball(90, 22, 11, GOLD) + path('M3 56Q22 22 46 44 66 18 88 42 104 32 117 50V60H3Z', LEAF) + water(56) + path('M34 40Q60 22 86 40Z', GOLD) + line('M42 40v20M78 40v20') + path('M20 58H100Q94 74 80 74H40Q26 74 20 58Z', RED),

  /* Film City */
  Noida: () => box(20, 34, 80, 44, INK, 4) + path('M18 33L16 21 94 4 97 16Z', PAPER) + path('M30 30L36 17 48 14 42 28ZM54 25L60 12 72 9 66 22ZM78 20L83 6 94 4 90 17Z', INK) + path('M52 45L74 56 52 67Z', GOLD),

  /* Cyber City */
  Gurgaon: () => ground(LEAF) + tower(12, 24, 34, '#8fd9f2') + tower(84, 24, 28, '#8fd9f2') + path('M42 74V20Q60 2 78 12V74Z', SEA) + line('M49 24Q60 14 71 18M49 36H71M49 48H71M49 60H71', 2.6),

  /* India Gate */
  Delhi: () => ground(LEAF) + box(20, 52, 80, 22, STONE) + box(32, 18, 56, 56, STONE) + box(28, 14, 64, 8, CREAM) + box(42, 5, 36, 9, STONE) + line('M32 32H88', 2.6) + arch(46, 35, 28, 39, CREAM) + arch(24, 60, 6, 14) + arch(90, 60, 6, 14),

  /* Gateway of India */
  Mumbai: () => box(14, 36, 92, 36, STONE) + box(38, 20, 44, 52, STONE) + spread(4, i => box([36, 50, 63, 77][i], 13, 7, 11, CREAM) + onion([39.5, 53.5, 66.5, 80.5][i], 13, 8, 7, STONE)) + line('M38 30H82', 2.6) + pointed(48, 32, 24, 40, CREAM) + arch(20, 48, 12, 24) + arch(88, 48, 12, 24) + water(74),

  Railway: () => line('M20 80L34 66M100 80L86 66', 4) + box(28, 8, 64, 60, RED, 12) + box(38, 18, 44, 20, '#c9f0fb', 4) + line('M60 18v20') + box(28, 44, 64, 8, GOLD) + ball(42, 60, 5, PAPER) + ball(78, 60, 5, PAPER) + line('M14 74H106', 4),
  Airport: () => path('M60 4Q68 8 68 24V34L112 56V66L68 54V68L80 76V82L60 77 40 82V76L52 68V54L8 66V56L52 34V24Q52 8 60 4Z', SEA) + path('M54 18Q60 12 66 18V24H54Z', PAPER),
  Power: () => ball(60, 32, 27, '#ffe08a') + path('M48 56H72V68Q60 78 48 68Z', STEEL) + line('M48 62H72', 2.6) + path('M64 12L47 36H58L54 52 73 27H61Z', GOLD) + line('M20 32H28M92 32H100M30 6L36 11M90 6L84 11', 3.4),
  Water: () => path('M14 24H62Q88 24 88 52H68Q68 44 58 44H14Z', STEEL) + box(8, 18, 10, 32, STEEL, 2) + box(40, 12, 9, 12, STEEL) + box(28, 5, 33, 8, RED, 4) + path('M78 58Q90 70 78 80 66 70 78 58Z', SEA),
  Start: () => path('M8 42L46 10V28H112V56H46V74Z', RED),
  Jail: () => box(26, 8, 68, 68, STONE, 3) + box(34, 16, 52, 52, INK) + `<g stroke="${STEEL}" stroke-width="5">${spread(4, i => `<path d="M${42 + 12 * i} 17V67"/>`)}</g>` + box(26, 38, 68, 8, STEEL),
  'Rest house': () => path('M88 6A16 16 0 1 0 104 28 13 13 0 0 1 88 6Z', GOLD) + ground(LEAF) + box(24, 44, 62, 30, CREAM) + path('M14 47L55 14 96 47Z', RED) + arch(47, 52, 16, 22, BROWN) + box(30, 53, 10, 10, GOLD) + box(70, 53, 10, 10, GOLD),
  Club: () => path('M24 10H96L60 46Z', ROSE) + path('M36 22H84L60 46Z', RANI) + line('M60 46V74M40 76H80', 4) + ball(86, 12, 8, GOLD),
  Treasure: () => path('M22 38Q22 14 44 14H76Q98 14 98 38Z', TEAL) + box(22, 38, 76, 36, TEAL) + line('M40 15V74M80 15V74') + line('M22 38H98', 4) + box(51, 30, 18, 20, GOLD, 3) + line('M60 38v5', 4),
  Chance: () => box(34, 4, 52, 74, RANI, 6) + `<text x="60" y="61" text-anchor="middle" font-family="Shrikhand,serif" font-size="56" fill="${PAPER}" stroke-width="7" paint-order="stroke">?</text>`,
  'Income tax': () => tax(LEAF),
  'Wealth tax': () => tax(PLUM)
};


function tax(fill) {
  return `${path('M46 20Q36 8 50 6 60 12 70 6 84 8 74 20Q102 38 96 64 92 80 60 80T24 64Q18 38 46 20Z', fill)}${line('M46 21H74', 4)}<text x="60" y="68" text-anchor="middle" font-family="Mukta,sans-serif" font-weight="800" font-size="42" fill="${PAPER}" stroke-width="6" paint-order="stroke">₹</text>`;
}

const HOUSE = `${box(5, 12, 20, 15, PAPER)}${path('M2 14L15 2 28 14Z', RED)}${box(12, 18, 6, 9, INK)}`;
const HOTEL = `${box(4, 8, 34, 25, RED)}${box(1, 4, 40, 6, GOLD, 1)}${spread(3, i => box(9 + 9 * i, 14, 5, 5, PAPER))}${box(17, 23, 8, 10, INK)}`;

const picture = (kind, size, drawing) => `<svg class="${kind}" viewBox="${size}" aria-hidden="true"><g stroke="${INK}" stroke-width="3" stroke-linejoin="round" stroke-linecap="round">${drawing}</g></svg>`;

export const placeArt = name => (PLACES[name] ? picture('place', '0 0 120 84', PLACES[name]()) : '');
export const houseArt = () => picture('house', '0 0 30 29', HOUSE);
export const hotelArt = () => picture('hotel', '0 0 42 35', HOTEL);
