import { FLAPS, FLAT, HALVES, SHUT, cross, dot, flapOf, foldPaper, minus, size, swung } from './paper.js';

/*
 * Draws the folded paper and moves it. Every value follows its target like a spring,
 * so a new move can start before the last one has settled.
 * The paper is painted on a canvas. Clear shapes above it take the taps, once it lies still.
 */

const SHEET = 100;
const CAMERA = 7.5;
const LIGHT = [-0.36, -0.48, 0.8];
const DARKEST = { colour: 0.42, number: 0.26, under: 0.2 };
const FLOOR = -0.16;
const FLAT_ENOUGH = 0.985;
const STEP = 1 / 240;
const LONGEST = 1 / 6;
const RULED = 17;
const NS = 'http://www.w3.org/2000/svg';
const VIEW = 260;
const WIDEST = 736;
const SHARP = 2;
const CORNERS = [[1, 1], [-1, 1], [-1, -1], [1, -1]];

/* stiffness and calm for each value: 1 is no overshoot. */
const SPRINGS = {
  right: [19, 0.62], down: [19, 0.62],
  tilt: [9, 1], zoom: [9, 0.9], panX: [9, 1], panY: [9, 1], hop: [15, 0.42],
  flap0: [10, 0.66], flap1: [10, 0.66], flap2: [10, 0.66], flap3: [10, 0.66],
  glow: [16, 1]
};
const REST = { right: 0, down: 0, tilt: 0.5, zoom: 1, panX: 0, panY: 0, hop: 0, flap0: 0, flap1: 0, flap2: 0, flap3: 0, glow: 0 };

const path = points => `M${points.map(([x, y]) => `${x} ${y}`).join('L')}Z`;

function make(name, attributes, parent) {
  const el = document.createElementNS(NS, name);
  for (const key in attributes) el.setAttribute(key, attributes[key]);
  return parent.appendChild(el);
}

/* The theme's own colours, for the canvas. */
function paintsOf(el, colours) {
  const style = getComputedStyle(el);
  const named = name => style.getPropertyValue(name).trim();
  return {
    paper: named('--piece-paper'), ink: named('--piece-ink'), glow: named('--piece-glow'), rule: named('--piece-rule'), gold: named('--gold'), word: named('--paint'), font: named('--text'),
    colours: colours.map(({ c }) => named(/--[\w-]+/.exec(c)[0]))
  };
}

/* The lines of a school notebook, cut off at the edges of a triangle. */
function ruled(points) {
  const lines = [];
  for (let y = -SHEET + RULED / 2; y < SHEET; y += RULED) {
    const cuts = points.flatMap(([ax, ay], k) => {
      const [bx, by] = points[(k + 1) % 3];
      return (ay < y) === (by < y) ? [] : [ax + (bx - ax) * (y - ay) / (by - ay)];
    });
    if (cuts.length === 2) lines.push(`M${cuts[0].toFixed(1)} ${y}H${cuts[1].toFixed(1)}`);
  }
  return lines.join('');
}

/* The move from flat paper to where three of its points are on the screen. */
function placed([a, b, c], [p, q, r]) {
  const [ux, uy, vx, vy] = [b[0] - a[0], b[1] - a[1], c[0] - a[0], c[1] - a[1]];
  const area = ux * vy - uy * vx;
  const along = axis => [((q[axis] - p[axis]) * vy - (r[axis] - p[axis]) * uy) / area, ((r[axis] - p[axis]) * ux - (q[axis] - p[axis]) * vx) / area];
  const [xx, xy] = along(0);
  const [yx, yy] = along(1);
  return [xx, yx, xy, yy, p[0] - xx * a[0] - xy * a[1], p[1] - yx * a[0] - yy * a[1]];
}

const turned = ([a, b, c]) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);

export function createModel(stage, { colours, onPick, still }) {
  const canvas = stage.querySelector('canvas');
  const svg = stage.querySelector('svg');
  const paint = canvas.getContext('2d');
  const now = { ...REST };
  const speed = Object.fromEntries(Object.keys(REST).map(key => [key, 0]));
  const faces = [];
  let paints = null;
  let wanted = { ...REST };
  let frame = 0;
  let last = 0;
  let picks = { kind: '', of: [] };
  let picked = '';
  let pressed = '';

  /* ---------- the pieces of paper ---------- */

  function addFace({ kind, at, points, text = '', textAt, key = '', colour = -1 }) {
    const flat = points.map(([x, y]) => [x * SHEET, y * SHEET]);
    const el = key ? make('path', { class: `tpface ${kind}`, d: path(flat), 'data-name': text }, svg) : null;
    faces.push({ el, kind, at, flat, key, colour, text, textAt, shape: new Path2D(path(flat)), drawing: null, reverse: null, back: false, screen: [], depth: 0, dark: 0, shown: false });
  }

  function build() {
    CORNERS.forEach(([x, y], q) => {
      for (const ridge of ['side', 'end']) {
        const beside = ridge === 'side' ? [x, 0] : [0, y];
        const points = [[0, 0], beside, [x, y]];
        addFace({ kind: 'colour', key: `colour${q}`, colour: q, points, at: ({ quarters }) => [quarters[q].tip, quarters[q][ridge], quarters[q].point], text: colours[q].name, textAt: [x * 0.52, y * 0.52] });
        addFace({ kind: 'under', points, at: ({ quarters }) => [[0, 0, -0.01], quarters[q][ridge], quarters[q].tip] });
      }
    });
    HALVES.forEach(([q, ridge], k) => {
      const number = k + 1;
      const [x, y] = CORNERS[q];
      const beside = ridge === 'side' ? [x, 0] : [0, y];
      addFace({ kind: 'number', key: `number${number}`, points: [[0, 0], beside, [x, y]], at: ({ quarters, centres }) => [centres[flapOf(number)], quarters[q][ridge], quarters[q].tip], text: String(number), textAt: [(beside[0] + x) / 3.05, (beside[1] + y) / 3.05] });
    });
    svg.addEventListener('click', tap);
    svg.addEventListener('pointerdown', event => press(faceAt(event)));
    for (const type of ['pointerup', 'pointercancel', 'pointerleave']) svg.addEventListener(type, () => press(''));
    svg.addEventListener('keydown', event => {
      if (event.key !== 'Enter' && event.key !== ' ') return;
      event.preventDefault();
      tap(event);
    });
  }

  /* Lines and letters are drawn once, then only moved. */
  function drawingOf({ kind, flat, text, textAt, shape }) {
    const sheet = document.createElement('canvas');
    sheet.width = sheet.height = 2 * SHEET * SHARP;
    const pen = sheet.getContext('2d');
    pen.scale(SHARP, SHARP);
    pen.translate(SHEET, SHEET);
    pen.clip(shape);
    if (kind !== 'colour') {
      pen.strokeStyle = paints.rule;
      pen.lineWidth = 1.1;
      pen.stroke(new Path2D(ruled(flat)));
    }
    if (!text) return sheet;
    pen.font = `800 ${kind === 'number' ? 37 : 25}px ${paints.font}`;
    pen.textAlign = 'center';
    pen.textBaseline = 'middle';
    pen.lineJoin = 'round';
    const [x, y] = [textAt[0] * SHEET, textAt[1] * SHEET + 1.5];
    pen.strokeStyle = pen.fillStyle = paints.ink;
    pen.lineWidth = 5;
    if (kind === 'colour') {
      pen.strokeText(text, x, y);
      pen.fillStyle = paints.word;
    }
    pen.fillText(text, x, y);
    return sheet;
  }

  function dress() {
    paints = paintsOf(stage, colours);
    faces.forEach(face => {
      face.drawing = drawingOf(face);
      face.reverse = drawingOf({ ...face, text: '' });
    });
  }

  const faceAt = event => (faces.find(({ el }) => el && el === event.target) || { key: '' }).key;

  function press(key) {
    if (key === pressed) return;
    pressed = isOffered(key) ? key : '';
    draw();
  }

  function isOffered(key) {
    const [, kind, k] = /^([a-z]+)(\d)$/.exec(key) || [];
    return kind === picks.kind && picks.of.includes(Number(k));
  }

  function tap(event) {
    const key = faceAt(event);
    if (isOffered(key)) onPick(key.slice(0, -1), Number(key.at(-1)));
  }

  /* ---------- from paper to screen ---------- */

  const isFlat = () => Math.hypot(now.right, now.down) > FLAT_ENOUGH * Math.PI / 2;

  function seen([x, y, z]) {
    const up = z - 0.62 + now.hop;
    const across = y * Math.cos(now.tilt) - up * Math.sin(now.tilt);
    const near = y * Math.sin(now.tilt) + up * Math.cos(now.tilt);
    const scale = SHEET * now.zoom * CAMERA / (CAMERA - near);
    return [(x + now.panX) * scale, (across + now.panY) * scale, near];
  }

  function place() {
    const quarters = foldPaper([now.right, now.down]);
    const flat = isFlat();
    const centres = FLAPS.map((flap, k) => (flat ? swung(flap, Math.max(0, now[`flap${k}`])) : [0, 0, 0]));
    for (const face of faces) {
      const { kind, at, flat: sheet } = face;
      face.shown = kind === 'under' ? flat : kind === 'colour' ? !flat : true;
      if (!face.shown) continue;
      const corners = at({ quarters, centres });
      const screen = corners.map(seen);
      const normal = cross(minus(corners[1], corners[0]), minus(corners[2], corners[0]));
      const light = Math.max(0, (normal[2] < 0 ? -1 : 1) * dot(normal, LIGHT) / size(normal));
      face.screen = screen;
      face.back = turned(screen) > 0 !== turned(sheet) > 0;
      face.dark = (1 - Math.min(1, light / LIGHT[2])) * DARKEST[kind];
      face.depth = kind === 'under' ? -9 : (screen[0][2] + screen[1][2] + screen[2][2]) / 3;
    }
    return quarters;
  }

  function fillOf({ kind, key, colour, back }) {
    if (kind === 'colour') return back ? paints.paper : paints.colours[colour];
    return key && (key === picked || key === pressed) ? paints.gold : paints.paper;
  }

  function drawFace(face, unit) {
    const { kind, key, screen, shape, back, dark, drawing, reverse } = face;
    const [xx, yx, xy, yy, x, y] = placed(face.flat, screen);
    paint.save();
    paint.transform(xx, yx, xy, yy, x, y);
    paint.fillStyle = fillOf(face);
    paint.fill(shape);
    if (kind === 'number' && key !== picked && key !== pressed && isOffered(key)) {
      paint.globalAlpha = Math.min(1, Math.max(0, now.glow));
      paint.fillStyle = paints.glow;
      paint.fill(shape);
    }
    paint.globalAlpha = key && key === pressed && kind === 'colour' ? dark / 3 : dark;
    paint.fillStyle = paints.ink;
    paint.fill(shape);
    paint.globalAlpha = 1;
    paint.drawImage(back ? reverse : drawing, -SHEET, -SHEET, 2 * SHEET, 2 * SHEET);
    paint.restore();
    paint.beginPath();
    screen.forEach(([sx, sy], k) => (k ? paint.lineTo(sx, sy) : paint.moveTo(sx, sy)));
    paint.closePath();
    paint.lineWidth = 2.6 / unit;
    paint.strokeStyle = paints.ink;
    paint.stroke();
  }

  function drawShadow(quarters) {
    const ground = quarters.flatMap(({ x, y, point, end, side }) => (x * y > 0 ? [side, point, end] : [end, point, side]));
    paint.globalAlpha = 0.16;
    paint.fillStyle = paints.ink;
    paint.fill(new Path2D(path(ground.map(([x, y]) => seen([x * 1.02 + 0.05, y * 1.02 + 0.09, FLOOR - now.hop])))));
    paint.globalAlpha = 1;
  }

  function draw() {
    const quarters = place();
    const { width, height } = canvas;
    if (!width || !height) return;
    const ratio = width / stage.clientWidth;
    const unit = Math.min(stage.clientWidth, stage.clientHeight, WIDEST) / VIEW;
    paint.setTransform(1, 0, 0, 1, 0, 0);
    paint.clearRect(0, 0, width, height);
    paint.setTransform(ratio * unit, 0, 0, ratio * unit, width / 2, height / 2);
    paint.lineJoin = 'round';
    drawShadow(quarters);
    for (const face of faces.filter(({ shown }) => shown).sort((a, b) => a.depth - b.depth)) drawFace(face, unit);
  }

  /* The nearest paper comes last, for taps too. */
  function settleTaps() {
    const held = svg.getRootNode().activeElement;
    const taps = faces.filter(({ el }) => el).sort((a, b) => a.depth - b.depth);
    const inOrder = [...svg.children].every((el, k) => el === taps[k].el);
    for (const { el, flat, screen, shown } of taps) {
      el.style.display = shown ? '' : 'none';
      if (shown) el.setAttribute('transform', `matrix(${placed(flat, screen).map(n => n.toFixed(3)).join(' ')})`);
      if (!inOrder) svg.appendChild(el);
    }
    if (!inOrder && held && svg.contains(held)) held.focus({ preventScroll: true });
  }

  function fit() {
    const ratio = Math.min(SHARP, window.devicePixelRatio || 1);
    const [width, height] = [Math.round(stage.clientWidth * ratio), Math.round(stage.clientHeight * ratio)];
    if (canvas.width === width && canvas.height === height) return;
    canvas.width = width;
    canvas.height = height;
    draw();
  }

  /* ---------- springs ---------- */

  /* The paper unfolds before a flap opens, and a flap shuts before the paper folds up. */
  function targetOf(key) {
    const open = Math.max(now.flap0, now.flap1, now.flap2, now.flap3) > 0.12;
    if ((key === 'right' || key === 'down') && open && isFlat()) return FLAT[0];
    if (key.startsWith('flap') && !isFlat()) return 0;
    return wanted[key];
  }

  function advance(seconds) {
    let moving = false;
    for (const key in SPRINGS) {
      const [stiffness, calm] = SPRINGS[key];
      const target = targetOf(key);
      speed[key] += (stiffness * stiffness * (target - now[key]) - 2 * calm * stiffness * speed[key]) * seconds;
      now[key] += speed[key] * seconds;
      if (key.startsWith('flap') && now[key] < 0) {
        now[key] = 0;
        speed[key] *= -0.25;
      }
      if (Math.abs(speed[key]) > 0.004 || Math.abs(wanted[key] - now[key]) > 0.0015) moving = true;
    }
    return moving;
  }

  function tick(time) {
    const passed = Math.min(LONGEST, (time - last) / 1000 || 0);
    last = time;
    let moving = true;
    for (let done = 0; done < passed; done += STEP) moving = advance(Math.min(STEP, passed - done));
    if (!moving) Object.assign(now, wanted);
    draw();
    if (!moving || picks.kind) settleTaps();
    frame = moving && stage.isConnected ? requestAnimationFrame(tick) : 0;
  }

  function wake() {
    if (frame) return;
    last = performance.now();
    frame = requestAnimationFrame(tick);
  }

  function to(targets) {
    wanted = { ...wanted, ...targets };
    if (still) jump(targets);
    else wake();
  }

  function jump(targets = {}) {
    wanted = { ...wanted, ...targets };
    Object.assign(now, wanted);
    for (const key in speed) speed[key] = 0;
    draw();
    settleTaps();
  }

  function push(key, amount) {
    if (still) return;
    speed[key] += amount;
    wake();
  }

  /* What can be tapped now: { kind, of, names }. */
  function offer({ kind = '', of = [], names = [] }) {
    picks = { kind, of };
    to({ glow: kind ? 1 : 0 });
    const named = new Set();
    for (const { el, key } of faces) {
      if (!el) continue;
      const can = isOffered(key);
      el.classList.toggle('can', can);
      ['role', 'tabindex', 'aria-label'].forEach(name => el.removeAttribute(name));
      if (!can || named.has(key)) continue;
      named.add(key);
      el.setAttribute('role', 'button');
      el.setAttribute('tabindex', '0');
      el.setAttribute('aria-label', names[of.indexOf(Number(key.at(-1)))]);
    }
  }

  function mark(key) {
    picked = key;
    draw();
  }

  build();
  dress();
  const watching = new ResizeObserver(fit);
  watching.observe(stage);
  fit();
  return {
    to, jump, push, offer, mark,
    dress() {
      dress();
      draw();
    },
    /* The middle of a number's flap, in parts of the drawing. */
    flapPoint(number) {
      const [x, y] = FLAPS[flapOf(number)];
      const [left, top] = seen([x * 0.6, y * 0.6, 0]);
      return [left, top];
    },
    stop() {
      watching.disconnect();
      cancelAnimationFrame(frame);
      frame = 0;
    }
  };
}

export { SHUT };
