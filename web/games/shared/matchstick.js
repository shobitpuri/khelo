const HEAD_LENGTH = 25;
const SPECKLES = 26;

const hash = n => {
  const s = Math.sin(n * 91.7) * 24634.6345;
  return s - Math.floor(s);
};

function headShape(ctx, end, height, swell) {
  const start = end - HEAD_LENGTH;
  const middle = height / 2;
  const radius = height * swell;
  ctx.beginPath();
  ctx.moveTo(start, 0);
  ctx.bezierCurveTo(start + 5, 0, start + 6, middle - radius, start + 13, middle - radius);
  ctx.bezierCurveTo(end - 3, middle - radius, end, middle - radius * 0.55, end, middle);
  ctx.bezierCurveTo(end, middle + radius * 0.55, end - 3, middle + radius, start + 13, middle + radius);
  ctx.bezierCurveTo(start + 6, middle + radius, start + 5, height, start, height);
  ctx.closePath();
}

export function drawWood(ctx, length, height) {
  if (length <= 0) return;
  const wood = ctx.createLinearGradient(0, 0, 0, height);
  wood.addColorStop(0, '#ffe9bd');
  wood.addColorStop(0.42, '#f3d199');
  wood.addColorStop(0.46, '#dcb074');
  wood.addColorStop(1, '#b98a4c');
  ctx.fillStyle = wood;
  ctx.fillRect(0, 0, length, height);
  ctx.fillStyle = 'rgba(120,78,34,.26)';
  for (let i = 0; i < length / 46; i++) {
    const x = i * 46 + hash(i) * 20;
    const width = Math.min(18 + hash(i + 9) * 34, length - x);
    if (width > 0) ctx.fillRect(x, height * (0.16 + hash(i + 5) * 0.7), width, 0.8);
  }
  ctx.fillStyle = '#fff3d6';
  ctx.fillRect(0, 0, Math.min(2.5, length), height);
}

function drawDip(ctx, end, height, colour) {
  const start = end - HEAD_LENGTH;
  const dip = ctx.createLinearGradient(start - 9, 0, start + 2, 0);
  dip.addColorStop(0, 'transparent');
  dip.addColorStop(1, colour);
  ctx.globalAlpha = 0.55;
  ctx.fillStyle = dip;
  ctx.fillRect(start - 9, 0, 11, height);
  ctx.globalAlpha = 1;
}

export function drawHead(ctx, end, height, colour) {
  const start = end - HEAD_LENGTH;
  const radius = height * 0.92;
  drawDip(ctx, end, height, colour);
  headShape(ctx, end, height, 0.92);
  ctx.fillStyle = colour;
  ctx.fill();
  ctx.save();
  ctx.clip();
  const round = ctx.createLinearGradient(0, height / 2 - radius, 0, height / 2 + radius);
  round.addColorStop(0, 'rgba(255,255,255,.42)');
  round.addColorStop(0.35, 'rgba(255,255,255,.06)');
  round.addColorStop(0.6, 'rgba(20,8,24,.08)');
  round.addColorStop(1, 'rgba(20,8,24,.5)');
  ctx.fillStyle = round;
  ctx.fillRect(start, height / 2 - radius, HEAD_LENGTH, radius * 2);
  for (let i = 0; i < SPECKLES; i++) {
    ctx.fillStyle = i % 2 ? 'rgba(255,255,255,.28)' : 'rgba(20,8,24,.24)';
    ctx.fillRect(start + 3 + hash(i) * (HEAD_LENGTH - 5), height / 2 + (hash(i + 40) - 0.5) * radius * 1.8, 1.2, 1.2);
  }
  ctx.restore();
  headShape(ctx, end, height, 0.92);
  ctx.strokeStyle = 'rgba(28,19,54,.7)';
  ctx.lineWidth = 1.2;
  ctx.stroke();
}

export function drawBurntHead(ctx, end, middle, height) {
  ctx.save();
  ctx.translate(0, middle - height / 2);
  headShape(ctx, end, height, 0.7);
  ctx.fillStyle = '#241619';
  ctx.fill();
  ctx.fillStyle = 'rgba(190,180,186,.3)';
  for (let i = 0; i < 9; i++) ctx.fillRect(end - 14 + hash(i) * 11, height * (0.1 + hash(i + 7) * 0.8), 1.4, 1.2);
  ctx.restore();
}
