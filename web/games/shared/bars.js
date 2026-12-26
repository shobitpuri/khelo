/* The phone's own bars, above and below the page, take the colour of the page. */

const FADED = 300;
const meta = document.querySelector('meta[name="theme-color"]');
let timer = 0;

function elementAtTop() {
  let el = document.elementFromPoint(innerWidth / 2, 1);
  while (el && el.shadowRoot) {
    const inside = el.shadowRoot.elementFromPoint(innerWidth / 2, 1);
    if (!inside || inside === el) break;
    el = inside;
  }
  return el;
}

const parentOf = el => el.assignedSlot || el.parentElement || el.getRootNode().host;

function colourAtTop() {
  for (let el = elementAtTop(); el; el = parentOf(el)) {
    const colour = getComputedStyle(el).backgroundColor;
    if (!/^(transparent|rgba\(.*, 0\))$/.test(colour)) return colour;
  }
  return '';
}

function asRgb(colour) {
  const canvas = document.createElement('canvas');
  const pen = canvas.getContext('2d');
  pen.fillStyle = colour;
  pen.fillRect(0, 0, 1, 1);
  const [red, green, blue] = pen.getImageData(0, 0, 1, 1).data;
  return `rgb(${red}, ${green}, ${blue})`;
}

function match() {
  const colour = colourAtTop();
  if (!colour) return;
  meta.content = asRgb(colour);
  document.documentElement.style.backgroundColor = meta.content;
}

export function matchBars() {
  if (window !== top || !meta) return;
  clearTimeout(timer);
  timer = setTimeout(match, FADED);
}

/* The opening screen covered the page until now. */
document.addEventListener('splashgone', matchBars);
