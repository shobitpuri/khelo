export function newBoard(rows, cols) {
  return {
    rows,
    cols,
    h: Array((rows + 1) * cols).fill(-1),
    v: Array(rows * (cols + 1)).fill(-1),
    boxes: Array(rows * cols).fill(-1)
  };
}

export function copyBoard(board) {
  return { ...board, h: board.h.slice(), v: board.v.slice(), boxes: board.boxes.slice() };
}

function boxEdges(board, box) {
  const r = Math.floor(box / board.cols);
  const c = box % board.cols;
  const left = r * (board.cols + 1) + c;
  return [['h', r * board.cols + c], ['h', (r + 1) * board.cols + c], ['v', left], ['v', left + 1]];
}

function boxesBeside(board, d, i) {
  const boxes = [];
  if (d === 'h') {
    const r = Math.floor(i / board.cols);
    const c = i % board.cols;
    if (r > 0) boxes.push((r - 1) * board.cols + c);
    if (r < board.rows) boxes.push(r * board.cols + c);
  } else {
    const r = Math.floor(i / (board.cols + 1));
    const c = i % (board.cols + 1);
    if (c > 0) boxes.push(r * board.cols + c - 1);
    if (c < board.cols) boxes.push(r * board.cols + c);
  }
  return boxes;
}

const sidesDrawn = (board, box) => boxEdges(board, box).filter(([d, i]) => board[d][i] >= 0).length;

export const isOpen = (board, d, i) => (d === 'h' || d === 'v') && board[d][i] === -1;

export function drawLine(board, d, i, who) {
  board[d][i] = who;
  const done = boxesBeside(board, d, i).filter(box => sidesDrawn(board, box) === 4);
  done.forEach(box => { board.boxes[box] = who; });
  return done;
}

export function openLines(board) {
  const lines = [];
  board.h.forEach((owner, i) => { if (owner < 0) lines.push({ d: 'h', i }); });
  board.v.forEach((owner, i) => { if (owner < 0) lines.push({ d: 'v', i }); });
  return lines;
}

export const isFinished = board => board.boxes.every(owner => owner >= 0);

const completes = (board, line) => boxesBeside(board, line.d, line.i).some(box => sidesDrawn(board, box) === 3);

const isSafe = (board, line) => boxesBeside(board, line.d, line.i).every(box => sidesDrawn(board, box) < 2);

function boxesGivenAway(board, line) {
  const work = copyBoard(board);
  drawLine(work, line.d, line.i, 0);
  let taken = 0;
  let next = openLines(work).find(l => completes(work, l));
  while (next) {
    taken += drawLine(work, next.d, next.i, 1).length;
    next = openLines(work).find(l => completes(work, l));
  }
  return taken;
}

export function chooseLine(board, level, pick) {
  const open = openLines(board);
  const taking = open.filter(line => completes(board, line));
  if (taking.length && (level > 1 || Math.random() < 0.5)) return pick(taking);
  if (level === 1) return pick(open);
  const safe = open.filter(line => isSafe(board, line));
  if (safe.length) return pick(safe);
  if (level === 2) return pick(open);
  let fewest = Infinity;
  let best = [];
  for (const line of open) {
    const given = boxesGivenAway(board, line);
    if (given < fewest) {
      fewest = given;
      best = [line];
    } else if (given === fewest) {
      best.push(line);
    }
  }
  return pick(best);
}
