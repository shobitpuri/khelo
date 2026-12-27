import { drawFlame, drawSmoke } from './flame.js';
import { drawBurntHead, drawHead, drawWood } from './matchstick.js';
import { REDUCED } from './util.js';

const FLAME = 56;
const SMALLEST_FLAME = 18;
const FLAME_REACH = 1.14;
const ABOVE = 86;
const BELOW = 36;
const SIDE = 56;
const SMOKE_TIME = 1.6;
const STILL_TIME = 2.4;

class KheloMatch extends HTMLElement {
  static observedAttributes = ['left', 'total', 'share', 'head'];

  connectedCallback() {
    if (!this.canvas) this.build();
    this.watcher.observe(this);
    this.show();
  }

  disconnectedCallback() {
    this.watcher.disconnect();
    clearTimeout(this.ticker);
    cancelAnimationFrame(this.frame);
  }

  attributeChangedCallback() {
    if (this.canvas) this.show();
  }

  build() {
    this.canvas = document.createElement('canvas');
    this.canvas.style.cssText = `position:absolute;left:-${SIDE}px;top:-${ABOVE}px;pointer-events:none`;
    this.context = this.canvas.getContext('2d');
    this.append(this.canvas);
    this.watcher = new ResizeObserver(() => {
      if (this.hasAttribute('share')) this.drawUnlit();
      else this.measureFrame();
    });
  }

  show() {
    cancelAnimationFrame(this.frame);
    clearTimeout(this.ticker);
    if (this.hasAttribute('share')) this.drawUnlit();
    else this.light();
  }

  drawUnlit() {
    const end = Math.max(0, Math.min(1, Number(this.getAttribute('share')))) * this.clientWidth;
    this.fitCanvas();
    drawWood(this.context, end - 14, this.clientHeight);
    drawHead(this.context, Math.max(end, 26), this.clientHeight, this.getAttribute('head') || '#cf2a1a');
  }

  light() {
    this.total = Number(this.getAttribute('total')) || 1;
    this.endsAt = performance.now() / 1000 + Number(this.getAttribute('left') || 0);
    this.measureFrame();
    this.draw(performance.now());
    this.waitForTick();
  }

  waitForTick() {
    const left = this.endsAt - performance.now() / 1000;
    if (left <= 0) return;
    this.ticker = setTimeout(() => {
      const seconds = Math.round(this.endsAt - performance.now() / 1000);
      this.measureFrame();
      if (seconds > 0) this.dispatchEvent(new CustomEvent('tick', { detail: seconds, bubbles: true, composed: true }));
      this.waitForTick();
    }, (left % 1 || 1) * 1000 + 5);
  }

  /* The box this match lies in, seen from the match. Its flame and glow stay inside. */
  measureFrame() {
    let frame = this.parentElement;
    while (frame && !parseFloat(getComputedStyle(frame).borderTopWidth)) frame = frame.parentElement;
    this.frameBox = null;
    this.flame = FLAME;
    if (!frame) return;
    const own = this.getBoundingClientRect();
    const box = frame.getBoundingClientRect();
    const scale = own.width / this.clientWidth || 1;
    const edge = parseFloat(getComputedStyle(frame).borderTopWidth);
    this.frameBox = { left: (box.left - own.left) / scale + edge, top: (box.top - own.top) / scale + edge, width: box.width / scale - 2 * edge, height: box.height / scale - 2 * edge };
    const room = this.clientHeight * 0.25 - this.frameBox.top;
    this.flame = Math.max(SMALLEST_FLAME, Math.min(FLAME, room / FLAME_REACH));
  }

  keepInside() {
    if (!this.frameBox) return;
    const { left, top, width, height } = this.frameBox;
    this.context.beginPath();
    this.context.rect(left, top, width, height);
    this.context.clip();
  }

  fitCanvas() {
    const ratio = Math.min(devicePixelRatio || 1, 2);
    const width = this.clientWidth + SIDE * 2;
    const height = this.clientHeight + ABOVE + BELOW;
    if (this.canvas.width !== Math.round(width * ratio) || this.canvas.height !== Math.round(height * ratio)) {
      this.canvas.width = Math.round(width * ratio);
      this.canvas.height = Math.round(height * ratio);
      this.canvas.style.width = `${width}px`;
      this.canvas.style.height = `${height}px`;
    }
    this.context.setTransform(ratio, 0, 0, ratio, 0, 0);
    this.context.clearRect(0, 0, width, height);
    this.context.translate(SIDE, ABOVE);
  }

  draw(now) {
    const seconds = now / 1000;
    const left = this.endsAt - seconds;
    const share = Math.max(0, Math.min(1, left / this.total));
    this.fitCanvas();
    this.context.save();
    this.keepInside();
    this.drawStick(share, left > 0 ? 1 : Math.max(0, 1 + left / SMOKE_TIME), REDUCED ? STILL_TIME : seconds);
    this.context.translate(share * this.clientWidth, this.clientHeight * 0.25);
    if (left > 0) drawFlame(this.context, REDUCED ? STILL_TIME : seconds, this.flame);
    else if (!REDUCED) drawSmoke(this.context, Math.min(1, -left / SMOKE_TIME), this.flame);
    this.context.restore();
    if (left > -SMOKE_TIME) this.frame = requestAnimationFrame(next => this.draw(next));
  }

  drawStick(share, heat, seconds) {
    const { context: ctx, clientWidth: width, clientHeight: height } = this;
    const tip = share * width;
    this.drawChar(ctx, tip, width, height);
    drawWood(ctx, tip, height);
    const scorch = ctx.createLinearGradient(tip - 34, 0, tip, 0);
    scorch.addColorStop(0, 'rgba(60,24,10,0)');
    scorch.addColorStop(1, 'rgba(38,14,10,.92)');
    ctx.fillStyle = scorch;
    ctx.fillRect(Math.max(0, tip - 34), 0, Math.min(34, tip), height);
    this.drawEmber(ctx, tip, height, heat, seconds, width - tip);
  }

  drawChar(ctx, tip, width, height) {
    ctx.strokeStyle = '#2a1a1c';
    ctx.lineWidth = height * 0.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(tip, height * 0.5);
    const curl = height * 0.5 - (width - tip) * 0.035;
    ctx.quadraticCurveTo((tip + width) / 2, height * 0.5, width - 12, curl);
    ctx.stroke();
    drawBurntHead(ctx, width, curl, height);
  }

  drawEmber(ctx, tip, height, heat, seconds, charred) {
    const pulse = heat * (0.8 + 0.2 * Math.sin(seconds * 7));
    const ember = ctx.createLinearGradient(tip - 6, 0, tip + 26, 0);
    ember.addColorStop(0, 'rgba(255,90,20,0)');
    ember.addColorStop(0.25, `rgba(255,150,40,${pulse})`);
    ember.addColorStop(0.55, `rgba(230,60,16,${pulse * 0.7})`);
    ember.addColorStop(1, 'rgba(160,30,10,0)');
    ctx.fillStyle = ember;
    ctx.fillRect(tip - 6, height * 0.25, 6 + Math.min(26, charred), height * 0.5);
  }
}

customElements.define('khelo-match', KheloMatch);
