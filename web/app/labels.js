import { maskArt } from '../games/imposter/art.js';

const PAPER = 'var(--paper)';
const INK = 'var(--ink)';
const ACCENT = 'var(--accent)';
const LABEL = 'var(--label)';
const RED = 'var(--art-red)';
const TEAL = 'var(--art-teal)';
const NAVY = 'var(--art-navy)';
const RANI = 'var(--art-rani)';
const LINE = `stroke="${INK}" stroke-width="3.6" stroke-linejoin="round"`;
const PAWN = 'M0-34a13 13 0 0 1 8 23c2 12 6 20 13 28v9h-42v-9c7-8 11-16 13-28a13 13 0 0 1 8-23Z';

const spread = (count, draw) => Array.from({ length: count }, (_, i) => draw(i)).join('');

function text(x, y, size, value, fill = INK) {
  return `<text x="${x}" y="${y}" text-anchor="middle" font-family="var(--text)" font-weight="800" font-size="${size}" fill="${fill}">${value}</text>`;
}

function pawn(x, y, scale, fill) {
  return `<path transform="translate(${x} ${y}) scale(${scale})" d="${PAWN}" fill="${fill}" stroke="${INK}" stroke-width="${3.6 / scale}" stroke-linejoin="round"/>`;
}

function card(x, y, turn, scale, fill, value, valueFill) {
  return `<g transform="translate(${x} ${y}) rotate(${turn}) scale(${scale})">
    <rect x="-20" y="-29" width="40" height="58" rx="6" fill="${fill}" stroke="${INK}" stroke-width="3"/>
    ${text(0, 10, 28, value, valueFill)}
  </g>`;
}

function tile(x, y, turn, fill, letter) {
  return `<g transform="translate(${x} ${y}) rotate(${turn})">
    <rect x="-23" y="-23" width="46" height="46" rx="7" fill="${fill}" ${LINE}/>
    ${text(0, 12, 34, letter)}
  </g>`;
}

/* Somebody in a car, down to the waist. */
function rider(x, y, size, fill) {
  return `<path d="M${x - size} 64v-${64 - y - size * 1.7}q0-${size} ${size}-${size}t${size} ${size}v${64 - y - size * 1.7}Z" fill="${fill}" ${LINE}/><circle cx="${x}" cy="${y}" r="${size}" fill="${fill}" ${LINE}/>`;
}

function wheel(x) {
  return `<circle cx="${x}" cy="84" r="11.5" fill="${INK}"/><circle cx="${x}" cy="84" r="4.6" fill="${PAPER}"/>`;
}

function starPoints(outer, inner) {
  const points = spread(12, i => {
    const radius = i % 2 ? inner : outer;
    const angle = Math.PI * i / 6;
    const x = 60 + radius * Math.sin(angle);
    const y = 60 - radius * Math.cos(angle);
    return `${x.toFixed(1)},${y.toFixed(1)} `;
  });
  return points.trim();
}

function marble([x, y, fill]) {
  return `<circle cx="${x}" cy="${y}" r="7" fill="${fill}" stroke="${INK}" stroke-width="2"/>`;
}

function disc(i) {
  const column = i % 4;
  const row = Math.floor(i / 4);
  const winning = column === 3 - row;
  const taken = row > 1 && (column + row) % 2 === 1;
  const fill = winning ? ACCENT : taken ? INK : LABEL;
  return `<circle cx="${24 + 24 * column}" cy="${24 + 24 * row}" r="9.5" fill="${fill}"/>`;
}

function dot(i) {
  return `<circle cx="${24 + 36 * (i % 3)}" cy="${24 + 36 * Math.floor(i / 3)}" r="7" fill="${PAPER}"/>`;
}

const MARBLES = [
  [60, 60, ACCENT], [77, 60, TEAL], [43, 60, TEAL],
  [69, 75, RANI], [51, 75, RANI], [51, 45, NAVY], [69, 45, NAVY]
];
const SNAKE = 'M22 100c26 12 44-2 38-20S28 62 34 44s34-6 48-16';

export const LABELS = {
  ludo: {
    colour: 'red',
    art: `${pawn(46, 66, 1.45, ACCENT)}
      <g transform="translate(88 82) rotate(14)">
        <rect x="-20" y="-20" width="40" height="40" rx="8" fill="${PAPER}" ${LINE}/>
        ${spread(6, i => `<circle cx="${i % 2 ? 9 : -9}" cy="${(Math.floor(i / 2) - 1) * 10}" r="4" fill="${INK}"/>`)}
      </g>`
  },
  snakes: {
    colour: 'leaf',
    art: `<path transform="rotate(14 60 60)" d="M44 10v100M74 10v100M44 28h30M44 48h30M44 68h30M44 88h30" stroke="${PAPER}" stroke-width="7" stroke-linecap="round"/>
      <path d="${SNAKE}" fill="none" stroke="${INK}" stroke-width="21" stroke-linecap="round"/>
      <path d="${SNAKE}" fill="none" stroke="${ACCENT}" stroke-width="14" stroke-linecap="round"/>
      <circle cx="84" cy="25" r="3.4" fill="${INK}"/>
      <path d="m92 22 14-6m-14 6 14 4" stroke="${INK}" stroke-width="3" stroke-linecap="round"/>`
  },
  business: {
    colour: 'gold',
    art: `<path d="M14 58 50 26l36 32v48H14Z" fill="${PAPER}" ${LINE}/>
      <path d="M40 106V80h20v26" fill="${INK}"/>
      <circle cx="84" cy="50" r="25" fill="${ACCENT}" ${LINE}/>
      ${text(84, 61, 34, '₹', PAPER)}`
  },
  chess: {
    colour: 'navy',
    art: `<path d="M32 104h58v-10c0-6-6-8-7-14 4-26 2-50-22-58l-7-10-5 13C36 32 28 46 24 58c-2 8 8 14 14 9l10-8c4 3 9 2 12 0-2 14-20 20-21 35-3 1-7 3-7 10Z" fill="${PAPER}" ${LINE}/>
      <circle cx="52" cy="42" r="4" fill="${INK}"/>
      <path d="M68 28c10 8 14 24 10 46" fill="none" stroke="${ACCENT}" stroke-width="6" stroke-linecap="round"/>`
  },
  partychess: {
    colour: 'rani',
    art: `${pawn(30, 66, 1.05, PAPER)}${pawn(90, 66, 1.05, 'var(--art-sea)')}${pawn(60, 74, 1.4, ACCENT)}`
  },
  wordtiles: {
    colour: 'teal',
    art: `${tile(34, 40, -10, PAPER, 'W')}${tile(82, 46, 8, ACCENT, 'O')}${tile(56, 86, -4, PAPER, 'W')}`
  },
  checkers: {
    colour: 'gold',
    art: `<polygon points="${starPoints(54, 31)}" fill="${PAPER}" ${LINE}/>
      ${MARBLES.map(marble).join('')}`
  },
  connect4: {
    colour: 'navy',
    art: `<rect x="8" y="8" width="104" height="104" rx="14" fill="${PAPER}" ${LINE}/>
      ${spread(16, disc)}`
  },
  clash: {
    colour: 'red',
    art: `${card(34, 64, -18, 1, TEAL, '7', PAPER)}${card(60, 58, 0, 1, ACCENT, '2')}${card(88, 64, 18, 1, INK, '+4', PAPER)}`
  },
  bluff: {
    colour: 'rani',
    art: `${card(60, 60, -6, 1.6, PAPER, '')}
      <path d="M16 46c14-8 28-6 44 2 16-8 30-10 44-2 2 24-8 34-22 32-12-2-16-10-22-10s-10 8-22 10c-14 2-24-8-22-32Z" fill="${ACCENT}" ${LINE}/>
      <ellipse cx="39" cy="60" rx="9" ry="6" fill="${INK}"/>
      <ellipse cx="81" cy="60" rx="9" ry="6" fill="${INK}"/>`
  },
  donkey: {
    colour: 'teal',
    art: `<path d="M60 6C28 6 17 32 17 58c0 22-5 38-11 54h108c-6-16-11-32-11-54C103 32 92 6 60 6Z" fill="var(--art-rani)" ${LINE}/>
      <path d="M20 112c6-16 11-32 11-52 0-26 10-41 29-41s29 15 29 41c0 20 5 36 11 52" fill="none" stroke="${ACCENT}" stroke-width="5"/>
      <path d="M50 80h20v14c0 8-20 8-20 0Z" fill="var(--art-skin-2)" ${LINE}/>
      <path d="M60 28c-17 0-22 14-22 29 0 18 11 31 22 31s22-13 22-31c0-15-5-29-22-29Z" fill="var(--art-skin-2)" ${LINE}/>
      <path d="M60 24c-20 0-26 15-25 38 8-6 14-14 17-24 4 3 12 3 16 0 3 10 9 18 17 24 1-23-5-38-25-38Z" fill="${INK}"/>
      <circle cx="60" cy="48" r="3.8" fill="var(--art-red)"/>
      <path d="M45 59c3-4 8-4 11 0M64 59c3-4 8-4 11 0M52 72c4 5 12 5 16 0" fill="none" stroke="${INK}" stroke-width="3.4" stroke-linecap="round"/>
      <g fill="${ACCENT}" ${LINE}><circle cx="36" cy="75" r="4.6"/><circle cx="84" cy="75" r="4.6"/></g>
      <path d="M43 98c8 10 26 10 34 0" fill="none" stroke="${ACCENT}" stroke-width="5" stroke-linecap="round"/>`
  },
  tambola: {
    colour: 'gold',
    art: `<circle cx="60" cy="60" r="48" fill="${ACCENT}" ${LINE}/>
      <circle cx="60" cy="60" r="31" fill="${PAPER}" ${LINE}/>
      ${text(60, 73, 38, '90')}`
  },
  seep: {
    colour: 'leaf',
    art: `<path d="M96 12 60 58" stroke="${INK}" stroke-width="13" stroke-linecap="round"/>
      <path d="M96 12 60 58" stroke="${PAPER}" stroke-width="7" stroke-linecap="round"/>
      <path d="M52 48 70 63 60 112 8 88Z" fill="${ACCENT}" ${LINE}/>
      <path d="M54 58 26 94M61.5 63.5 43 102M47 53l22 16" stroke="${INK}" stroke-width="3" stroke-linecap="round"/>`
  },
  npat: {
    colour: 'rani',
    art: `<g transform="rotate(45 60 60)" ${LINE}>
        <path d="M46 14h28v68L60 108 46 82Z" fill="${ACCENT}"/>
        <path d="M46 82h28L60 108ZM46 14h28v14H46Z" fill="${PAPER}"/>
        <path d="M56 101h8l-4 8Z" fill="${INK}"/>
        <path d="M60 28v54" fill="none"/>
      </g>`
  },
  teendopaanch: {
    colour: 'rani',
    art: `${card(32, 66, -20, 1.05, ACCENT, '3')}${card(60, 58, 0, 1.05, PAPER, '2')}${card(88, 66, 20, 1.05, NAVY, '5', PAPER)}`
  },
  teenpatti: {
    colour: 'teal',
    art: `${card(34, 66, -22, 1.05, PAPER, 'A')}${card(60, 58, 0, 1.05, ACCENT, 'A')}${card(86, 66, 22, 1.05, PAPER, 'A')}`
  },
  poker: {
    colour: 'red',
    art: `<circle cx="60" cy="60" r="48" fill="${ACCENT}" ${LINE}/>
      <g stroke="${INK}" stroke-width="3.6">${spread(8, i => `<path d="M60 12v14" stroke-width="12" stroke="${PAPER}" transform="rotate(${i * 45} 60 60)"/>`)}</g>
      <circle cx="60" cy="60" r="48" fill="none" ${LINE}/><circle cx="60" cy="60" r="32" fill="${PAPER}" ${LINE}/>
      <path d="M60 38c10 12 20 17 20 27 0 9-11 12-17 5 0 6 2 10 5 13H52c3-3 5-7 5-13-6 7-17 4-17-5 0-10 10-15 20-27Z" fill="${INK}"/>`
  },
  tictactoe: {
    colour: 'navy',
    art: `<path d="M66 10v36M10 72h36" stroke="${PAPER}" stroke-width="4" stroke-linecap="round" opacity=".55"/>
      <path d="m16 18 38 38m0-38L16 56" stroke="${ACCENT}" stroke-width="14" stroke-linecap="round"/>
      <circle cx="82" cy="80" r="22" fill="none" stroke="${PAPER}" stroke-width="13"/>`
  },
  rmcs: {
    colour: 'red',
    art: `<path d="m14 38 24 22 22-38 22 38 24-22-10 58H24Z" fill="${ACCENT}" ${LINE}/>
      <path d="M24 88h72v16H24Z" fill="${PAPER}" ${LINE}/>
      <g fill="${PAPER}" ${LINE}><circle cx="14" cy="34" r="7"/><circle cx="60" cy="19" r="8"/><circle cx="106" cy="34" r="7"/></g>`
  },
  dots: {
    colour: 'teal',
    art: `<path d="M24 24h36v36H24Z" fill="${ACCENT}"/>
      <path d="M24 24h36v36H24Zm36 36h36M60 60v36" fill="none" stroke="${PAPER}" stroke-width="6" stroke-linejoin="round"/>
      ${spread(9, dot)}`
  },
  hangman: {
    colour: 'gold',
    art: `<path d="M18 108h52M32 108V14h46v16" fill="none" stroke="${INK}" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/>
      <g fill="none" stroke="${RED}" stroke-width="6.5" stroke-linecap="round">
        <circle cx="78" cy="43" r="12"/>
        <path d="M78 56v24M78 62 64 72m14-10 14 10M78 80 67 95m11-15 11 15"/>
      </g>`
  },
  atlas: {
    colour: 'leaf',
    art: `<circle cx="56" cy="64" r="46" fill="${PAPER}" ${LINE}/>
      <path d="M56 18c-28 26-28 66 0 92 28-26 28-66 0-92ZM10 64h92M18 40h76M18 88h76" fill="none" stroke="${INK}" stroke-width="2.6"/>
      <path d="M88 8a20 20 0 0 1 20 20c0 14-20 32-20 32S68 42 68 28A20 20 0 0 1 88 8Z" fill="${ACCENT}" ${LINE}/>
      <circle cx="88" cy="28" r="7" fill="${INK}"/>`
  },
  mahjong: {
    colour: 'leaf',
    art: '<image href="games/mahjong/label.webp" width="120" height="120"/>'
  },
  solitaire: {
    colour: 'navy',
    art: [['K', 22, 8, ACCENT, INK], ['Q', 36, 31, PAPER, RED], ['J', 50, 54, ACCENT, INK]]
      .map(([letter, x, y, fill, ink]) => `<rect x="${x}" y="${y}" width="46" height="60" rx="7" fill="${fill}" ${LINE}/>${text(x + 14, y + 21, 20, letter, ink)}`).join('')
  },
  marbles: {
    colour: 'teal',
    art: `<circle cx="60" cy="60" r="50" fill="${ACCENT}" ${LINE}/>
      ${[[60, 26], [26, 60], [60, 94], [94, 60]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="13" fill="${PAPER}" ${LINE}/>`).join('')}
      <circle cx="60" cy="60" r="14" fill="${RED}" ${LINE}/>`
  },
  sudoku: {
    colour: 'gold',
    art: `<rect x="14" y="14" width="92" height="92" rx="8" fill="${PAPER}" ${LINE}/>
      <path d="M44.700 14v92M75.300 14v92M14 44.700h92M14 75.300h92" stroke="${INK}" stroke-width="3.6"/>
      ${text(29, 40, 28, '5')}${text(60, 71, 28, '9', RED)}${text(91, 101, 28, '1')}${text(91, 40, 28, '3')}${text(29, 101, 28, '7')}`
  },
  queens: {
    colour: 'rani',
    art: `<g ${LINE}>
        <path d="M14 14h46v46H14Z" fill="${ACCENT}"/><path d="M60 14h46v46H60Z" fill="${PAPER}"/><path d="M14 60h46v46H14Z" fill="${PAPER}"/><path d="M60 60h46v46H60Z" fill="${TEAL}"/>
      </g>
      <path d="M34 86 26 42l17 14 17-26 17 26 17-14-8 44Z" fill="${PAPER}" ${LINE}/>
      <path d="M34 86h52v10H34Z" fill="${RED}" ${LINE}/>
      <g fill="${RED}" ${LINE}><circle cx="26" cy="40" r="5"/><circle cx="60" cy="28" r="5"/><circle cx="94" cy="40" r="5"/></g>`
  },
  crossword: {
    colour: 'leaf',
    art: `${[['K', 8, 34], ['H', 34, 34, ACCENT], ['E', 60, 34], ['L', 86, 34]].map(([letter, x, y, fill = PAPER]) => `<rect x="${x}" y="${y}" width="26" height="26" fill="${fill}" ${LINE}/>${text(x + 13, y + 21, 21, letter)}`).join('')}
      ${[['A', 8], ['T', 60], ['H', 86]].map(([letter, y]) => `<rect x="34" y="${y}" width="26" height="26" fill="${PAPER}" ${LINE}/>${text(47, y + 21, 21, letter)}`).join('')}`
  },
  tippy: {
    colour: 'navy',
    art: `<g ${LINE}>
        <path d="M60.0 46.7L55.8 28.6L94.5 10.2Z" fill="${PAPER}"/>
        <path d="M60.0 46.7L55.8 28.6L13.7 20.6Z" fill="${TEAL}"/>
        <path d="M60.0 46.7L90.3 52.8L94.5 10.2Z" fill="${PAPER}"/>
        <path d="M60.0 46.7L29.4 61.0L13.7 20.6Z" fill="${TEAL}"/>
        <path d="M60.0 46.7L90.3 52.8L109.7 89.3Z" fill="${RED}"/>
        <path d="M60.0 46.7L29.4 61.0L22.1 101.5Z" fill="${ACCENT}"/>
        <path d="M60.0 46.7L64.4 86.9L109.7 89.3Z" fill="${RED}"/>
        <path d="M60.0 46.7L64.4 86.9L22.1 101.5Z" fill="${ACCENT}"/>
      </g>`
  },
  zindagi: {
    colour: 'gold',
    art: `<g transform="translate(0 -8)"><path d="M8 113C15 97 33 91 60 91s45 6 52 22Z" fill="${PAPER}" ${LINE}/>
      <path d="M27 105q33-9 66 0" fill="none" stroke="${INK}" stroke-width="3.6" stroke-linecap="round" stroke-dasharray="9 10.500"/>
      ${rider(21, 48, 6.5, PAPER)}${rider(40, 38, 9, TEAL)}${rider(63, 36, 9.5, PAPER)}
      <path d="M88 58 79 33" fill="none" stroke="${INK}" stroke-width="5" stroke-linecap="round"/>
      <path d="M9 64q0-7 7-7h70c15 1 25 6 25 17v5q0 5-5 5H14q-5 0-5-5Z" fill="${RED}" ${LINE}/>
      <path d="M50 58v17h23V58" fill="none" ${LINE}/>
      <path d="M100 66q8 2 10 9h-8q-3-4-2-9Z" fill="${PAPER}" stroke="${INK}" stroke-width="2.6" stroke-linejoin="round"/>
      ${wheel(31)}${wheel(90)}</g>`
  },
  imposter: {
    colour: 'teal',
    art: `${pawn(25, 62, 1.15, PAPER)}${pawn(95, 62, 1.15, PAPER)}${pawn(60, 68, 1.75, RED)}
      <g transform="translate(60 68) scale(1.75)">${maskArt}</g>`
  }
};

export function labelArt(id) {
  return `<svg class="art" viewBox="0 0 120 120" aria-hidden="true">${LABELS[id].art}</svg>`;
}
