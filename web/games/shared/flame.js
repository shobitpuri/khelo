const TONGUES = [
  { width: 1, height: 1, sway: 1, stops: [[0, 'rgba(255,122,24,.95)'], [0.45, 'rgba(244,84,18,.92)'], [1, 'rgba(206,34,16,0)']] },
  { width: 0.72, height: 0.78, sway: 0.85, stops: [[0, 'rgba(255,190,46,1)'], [0.55, 'rgba(255,158,28,.95)'], [1, 'rgba(255,120,20,0)']] },
  { width: 0.44, height: 0.52, sway: 0.6, stops: [[0, 'rgba(255,252,226,1)'], [0.6, 'rgba(255,232,140,.95)'], [1, 'rgba(255,206,70,0)']] }
];
const STEPS = 14;
const SPARK_EVERY = 0.35;

const hash = n => {
  const s = Math.sin(n * 127.1) * 43758.5453;
  return s - Math.floor(s);
};

function drift(t) {
  const whole = Math.floor(t);
  const part = t - whole;
  const smooth = part * part * (3 - 2 * part);
  return (hash(whole) + (hash(whole + 1) - hash(whole)) * smooth) * 2 - 1;
}

function halfWidth(up) {
  const belly = Math.sin(Math.PI * Math.min(1, up * 0.72 + 0.28));
  return belly * (1 - up ** 2.2);
}

function lean(up, time) {
  const slow = drift(time * 1.1) * 0.5;
  const quick = drift(time * 3.4 - up * 2.6 + 40) * 0.5;
  return up ** 1.5 * (slow + quick);
}

function outline(tongue, time, size) {
  const reach = size * tongue.height * (1 + drift(time * 5 + 9) * 0.12);
  const left = [];
  const right = [];
  for (let i = 0; i <= STEPS; i++) {
    const up = i / STEPS;
    const x = lean(up, time) * size * 0.26 * tongue.sway;
    const ripple = 1 + drift(time * 6 - up * 5 + 20 * tongue.width) * 0.22 * up;
    const half = halfWidth(up) * size * 0.23 * tongue.width * ripple;
    left.push([x - half, -up * reach]);
    right.unshift([x + half, -up * reach]);
  }
  return { reach, points: [...left, ...right] };
}

function trace(ctx, points) {
  ctx.beginPath();
  points.forEach(([x, y], i) => {
    const [nextX, nextY] = points[(i + 1) % points.length];
    if (i === 0) ctx.moveTo((x + nextX) / 2, (y + nextY) / 2);
    else ctx.quadraticCurveTo(x, y, (x + nextX) / 2, (y + nextY) / 2);
  });
  ctx.closePath();
}

function drawGlow(ctx, time, size) {
  const radius = size * (0.95 + drift(time * 4) * 0.08);
  const glow = ctx.createRadialGradient(0, -size * 0.4, 0, 0, -size * 0.4, radius);
  glow.addColorStop(0, 'rgba(255,170,50,.5)');
  glow.addColorStop(0.45, 'rgba(255,130,30,.18)');
  glow.addColorStop(1, 'rgba(255,110,20,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(-radius, -size * 0.4 - radius, radius * 2, radius * 2);
}

function drawTongue(ctx, tongue, time, size) {
  const { reach, points } = outline(tongue, time, size);
  const fill = ctx.createLinearGradient(0, 0, 0, -reach);
  for (const [at, colour] of tongue.stops) fill.addColorStop(at, colour);
  ctx.fillStyle = fill;
  trace(ctx, points);
  ctx.fill();
}

function drawBlueBase(ctx, size) {
  const blue = ctx.createRadialGradient(0, 0, 0, 0, 0, size * 0.15);
  blue.addColorStop(0, 'rgba(64,104,255,.6)');
  blue.addColorStop(1, 'rgba(64,104,255,0)');
  ctx.fillStyle = blue;
  ctx.fillRect(-size * 0.15, -size * 0.15, size * 0.3, size * 0.15);
}

function drawSparks(ctx, time, size) {
  const newest = Math.floor(time / SPARK_EVERY);
  for (let n = newest; n > newest - 4; n--) {
    if (hash(n + 3) < 0.45) continue;
    const age = (time - n * SPARK_EVERY) / 1.1;
    if (age > 1) continue;
    const x = (hash(n) - 0.5) * size * 0.3 + drift(time * 2 + n) * size * 0.2 * age;
    const y = -size * (0.55 + age * 0.9);
    ctx.fillStyle = `rgba(255,${Math.round(200 - 110 * age)},60,${(1 - age).toFixed(2)})`;
    ctx.beginPath();
    ctx.arc(x, y, size * 0.022 * (1.3 - age), 0, Math.PI * 2);
    ctx.fill();
  }
}

export function drawFlame(ctx, time, size) {
  drawGlow(ctx, time, size);
  for (const tongue of TONGUES) drawTongue(ctx, tongue, time, size);
  drawBlueBase(ctx, size);
  drawSparks(ctx, time, size);
}

export function drawSmoke(ctx, age, size) {
  for (let i = 0; i < 9; i++) {
    const up = age * 1.5 - i * 0.09;
    if (up <= 0 || up >= 1.3) continue;
    const x = Math.sin(up * 6 - age * 2) * size * 0.13 * up;
    const fade = Math.max(0, 1 - age) * (1 - up / 1.3) * 0.32;
    ctx.fillStyle = `rgba(120,112,128,${fade.toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(x, -up * size * 1.2, size * (0.04 + up * 0.13), 0, Math.PI * 2);
    ctx.fill();
  }
}
