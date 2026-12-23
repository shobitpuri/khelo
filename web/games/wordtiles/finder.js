import { WORDS, isPrefix } from './words.js';
import { ALPHABET, CENTER, SIZE, analyse } from './board.js';
/* ---------- computer word finder ---------- */

export function findMoves(board, rack, firstMove) {
  const found = new Map();
  const counts = {};
  for (const t of rack) counts[t] = (counts[t] || 0) + 1;
  const empty = sq => !board[sq];
  const hasNeighbour = sq => {
    const r = Math.floor(sq / SIZE);
    const c = sq % SIZE;
    return (r > 0 && board[sq - SIZE]) || (r < SIZE - 1 && board[sq + SIZE]) || (c > 0 && board[sq - 1]) || (c < SIZE - 1 && board[sq + 1]);
  };
  const isAnchor = sq => empty(sq) && (firstMove ? sq === CENTER : hasNeighbour(sq));
  let budget = 60000;

  for (const [dr, dc] of [[0, 1], [1, 0]]) {
    const cross = Array(SIZE * SIZE).fill(null);
    for (let sq = 0; sq < SIZE * SIZE; sq++) {
      if (!empty(sq)) continue;
      const r = Math.floor(sq / SIZE);
      const c = sq % SIZE;
      let before = '';
      let rr = r - dc;
      let cc = c - dr;
      while (rr >= 0 && cc >= 0 && board[rr * SIZE + cc]) {
        before = board[rr * SIZE + cc].l + before;
        rr -= dc;
        cc -= dr;
      }
      let after = '';
      rr = r + dc;
      cc = c + dr;
      while (rr < SIZE && cc < SIZE && board[rr * SIZE + cc]) {
        after += board[rr * SIZE + cc].l;
        rr += dc;
        cc += dr;
      }
      if (before || after) cross[sq] = new Set([...ALPHABET].filter(l => WORDS.has(before + l + after)));
    }

    for (let line = 0; line < SIZE; line++) {
      const at = pos => (dr === 0 ? line * SIZE + pos : pos * SIZE + line);
      const record = placed => {
        const key = placed.map(t => t.sq + t.l + (t.b ? '*' : '')).sort().join('|');
        if (!found.has(key)) found.set(key, placed.map(t => ({ ...t })));
      };
      const letters = () => Object.keys(counts).filter(k => counts[k] > 0);

      const extend = (partial, pos, placed, anchor) => {
        if (--budget < 0) return;
        if (pos >= SIZE) {
          if (pos > anchor && placed.length && WORDS.has(partial)) record(placed);
          return;
        }
        const sq = at(pos);
        if (board[sq]) {
          const next = partial + board[sq].l;
          if (isPrefix(next)) extend(next, pos + 1, placed, anchor);
          return;
        }
        if (pos > anchor && placed.length && WORDS.has(partial)) record(placed);
        const checks = cross[sq];
        for (const tile of letters()) {
          const options = tile === '?' ? [...ALPHABET] : [tile];
          for (const l of options) {
            if (checks && !checks.has(l)) continue;
            const next = partial + l;
            if (!isPrefix(next)) continue;
            counts[tile]--;
            placed.push({ sq, l, b: tile === '?' });
            extend(next, pos + 1, placed, anchor);
            placed.pop();
            counts[tile]++;
          }
        }
      };

      const left = (partial, tiles, limit, anchor) => {
        const placed = tiles.map((t, k) => ({ sq: at(anchor - tiles.length + k), l: t.l, b: t.b }));
        extend(partial, anchor, placed, anchor);
        if (limit <= 0) return;
        for (const tile of letters()) {
          const options = tile === '?' ? [...ALPHABET] : [tile];
          for (const l of options) {
            const next = partial + l;
            if (!isPrefix(next)) continue;
            counts[tile]--;
            tiles.push({ l, b: tile === '?' });
            left(next, tiles, limit - 1, anchor);
            tiles.pop();
            counts[tile]++;
          }
        }
      };

      for (let anchor = 0; anchor < SIZE; anchor++) {
        if (!isAnchor(at(anchor))) continue;
        if (anchor > 0 && board[at(anchor - 1)]) {
          let start = anchor - 1;
          while (start > 0 && board[at(start - 1)]) start--;
          let prefix = '';
          for (let p = start; p < anchor; p++) prefix += board[at(p)].l;
          if (isPrefix(prefix)) extend(prefix, anchor, [], anchor);
        } else {
          let limit = 0;
          let p = anchor - 1;
          while (p >= 0 && empty(at(p)) && !isAnchor(at(p)) && limit < rack.length - 1) {
            limit++;
            p--;
          }
          left('', [], limit, anchor);
        }
      }
    }
  }

  const moves = [];
  for (const placed of found.values()) {
    const tiles = placed.map(t => ({ sq: t.sq, l: t.l, b: t.b }));
    const result = analyse(board, tiles, firstMove);
    if (result.ok) moves.push({ placed: tiles, score: result.score, words: result.words });
  }
  return moves;
}

export function chooseCpuMove(moves, level) {
  if (!moves.length) return null;
  moves.sort((a, b) => b.score - a.score || b.placed.length - a.placed.length);
  if (level === 3) return moves[0];
  if (level === 2) return moves[Math.floor(Math.random() * Math.min(5, moves.length))];
  const modest = moves.filter(m => m.score <= moves[0].score * 0.55 && m.placed.length <= 4);
  const pool = modest.length ? modest : moves.slice(Math.floor(moves.length / 2));
  return pool[Math.floor(Math.random() * Math.min(pool.length, 12))];
}
