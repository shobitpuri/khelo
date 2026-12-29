/* The road: which squares there are, how they connect, and where they lie on a board of 1600 by 1000. */

export const WIDTH = 1600;
export const HEIGHT = 1000;
export const START = 0;

/* A stretch that joins another ends one square before it. A joined one starts right where they meet.
   p payday, a action, h house, e pet, b baby, t twins, w lucky wheel, s story, r risky story. Words are stops. */
const STRETCHES = {
  college: { from: 'start', squares: 's a s a s a s a s graduation', line: [[120, 905], [105, 785], [190, 695], [320, 700], [400, 765], [480, 715], [570, 765]] },
  work: { joins: true, from: 'start', squares: 'p a s p a s p', line: [[120, 905], [250, 915], [390, 900], [505, 860], [570, 765]] },
  city: { from: ['college', 'work'], squares: 'p a h a s p e a s p a wedding', line: [[570, 765], [700, 745], [785, 850], [920, 890], [1060, 830], [1120, 705]] },
  coast: { from: 'city', squares: 'a p s h a e p a w s p h a p a night', line: [[1120, 705], [1255, 700], [1400, 770], [1505, 665], [1470, 525], [1340, 480], [1200, 525], [1060, 545]] },
  evenings: { joins: true, from: 'coast', squares: 's a p s a h p a s', line: [[1060, 545], [1010, 650], [900, 700], [785, 650], [715, 545], [700, 420]] },
  straight: { joins: true, from: 'coast', squares: 'a p s a p w', line: [[1060, 545], [960, 500], [835, 430], [700, 420]] },
  lake: { joined: true, from: ['evenings', 'straight'], squares: 'p a h s p e a w p a family', line: [[700, 420], [585, 480], [490, 575], [350, 590], [220, 525], [145, 400]] },
  home: { from: 'lake', squares: 'b a p t s b p a s babies', line: [[145, 400], [100, 270], [190, 165], [330, 190], [410, 300], [560, 300]] },
  free: { joins: true, from: 'lake', squares: 'a p w s a p e', line: [[145, 400], [280, 395], [400, 430], [500, 390], [560, 300]] },
  hills: { from: ['home', 'free'], squares: 'p a h a p s w e p a h p risk', line: [[560, 300], [610, 185], [740, 125], [880, 165], [960, 285], [1080, 335], [1200, 325]] },
  peaks: { joins: true, from: 'hills', squares: 'r r a r p r w r r', line: [[1200, 325], [1185, 215], [1270, 145], [1350, 235], [1425, 160], [1510, 200]] },
  valley: { joins: true, from: 'hills', squares: 'p a s p a p s', line: [[1200, 325], [1310, 375], [1425, 375], [1505, 300], [1510, 200]] },
  sunset: { joined: true, from: ['peaks', 'valley'], squares: 'p h a p w a p a retirement', line: [[1510, 200], [1480, 85], [1350, 55], [1200, 60], [1085, 85], [1040, 165]] }
};

const TYPES = { p: 'payday', a: 'action', h: 'house', e: 'pet', b: 'baby', t: 'twins', w: 'lucky', s: 'story', r: 'story' };

export const STOPS = ['graduation', 'wedding', 'night', 'family', 'babies', 'risk', 'retirement'];

/* ---------- where things lie ---------- */

const FINE = 24;

function curve([a, b, c, d], t) {
  const at = k => 0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t ** 3);
  return [at(0), at(1)];
}

function smooth(line) {
  const points = [line[0], ...line, line[line.length - 1]];
  const drawn = [line[0]];
  for (let k = 0; k + 3 < points.length; k++) {
    for (let step = 1; step <= FINE; step++) drawn.push(curve(points.slice(k, k + 4), step / FINE));
  }
  return drawn;
}

/* Points at equal distances along a line. */
function evenly(line, count) {
  const drawn = smooth(line);
  const far = [0];
  for (let k = 1; k < drawn.length; k++) far.push(far[k - 1] + Math.hypot(drawn[k][0] - drawn[k - 1][0], drawn[k][1] - drawn[k - 1][1]));
  return Array.from({ length: count + 1 }, (_, n) => {
    const wanted = far[far.length - 1] * n / count;
    const k = Math.max(1, far.findIndex(distance => distance >= wanted - 1e-6));
    const part = (wanted - far[k - 1]) / (far[k] - far[k - 1] || 1);
    const [x, y] = [0, 1].map(axis => drawn[k - 1][axis] + (drawn[k][axis] - drawn[k - 1][axis]) * part);
    return { x, y, turn: Math.atan2(drawn[k][1] - drawn[k - 1][1], drawn[k][0] - drawn[k - 1][0]) };
  });
}

/* ---------- the squares ---------- */

function build() {
  const [x, y] = STRETCHES.college.line[0];
  const squares = [{ type: 'start', stretch: 'start', x, y, turn: -Math.PI / 2, next: [] }];
  const ends = { start: 0 };
  let stories = 0;
  for (const [stretch, { from, squares: letters, line, joins, joined }] of Object.entries(STRETCHES)) {
    const kinds = letters.split(' ');
    const places = evenly(line, kinds.length + (joins ? 1 : 0) - (joined ? 1 : 0));
    kinds.forEach((kind, k) => {
      const at = squares.length;
      const square = { type: TYPES[kind] || kind, stretch, ...places[k + (joined ? 0 : 1)], next: [] };
      if (square.type === 'story') square.story = stories++;
      if (kind === 'r') square.risky = true;
      if (joined && !k) square.joined = true;
      squares.push(square);
      if (k) squares[at - 1].next.push(at);
      else [from].flat().forEach(before => squares[ends[before]].next.push(at));
    });
    ends[stretch] = squares.length - 1;
  }
  return squares;
}

export const SQUARES = build();

export const isStop = at => STOPS.includes(SQUARES[at].type);

/* Which way each road goes, where the road splits. */
export function roadTo(at, stretch) {
  return SQUARES[at].next.find(next => SQUARES[next].stretch === stretch);
}

/* The squares a car drives over: a stop sign ends the drive. */
export function drive(at, count, first = SQUARES[at].next[0]) {
  const path = [];
  let next = first;
  while (path.length < count && next !== undefined) {
    path.push(next);
    if (isStop(next)) break;
    [next] = SQUARES[next].next;
  }
  return path;
}

/* How many squares are still to go, along the shortest road. */
const LEFT = [];
for (let at = SQUARES.length - 1; at >= 0; at--) {
  LEFT[at] = SQUARES[at].next.length ? 1 + Math.min(...SQUARES[at].next.map(next => LEFT[next])) : 0;
}
export const squaresLeft = at => LEFT[at];
