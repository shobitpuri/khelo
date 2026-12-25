/* A TV remote has arrows and OK: each arrow moves to the nearest button that way. */

const WAYS = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
const SIDEWAYS_COSTS = 2.5;

function centreOf(el) {
  const box = el.getBoundingClientRect();
  return [box.left + box.width / 2, box.top + box.height / 2];
}

function reachable(scope) {
  return [...scope.querySelectorAll('button:not(:disabled), a[href], input')].filter(el => {
    const box = el.getBoundingClientRect();
    return box.width && !el.closest('[inert]') && getComputedStyle(el).visibility === 'visible';
  });
}

function nearest(from, [right, down], buttons) {
  const [x, y] = centreOf(from);
  const costs = buttons.filter(el => el !== from).map(el => {
    const [toX, toY] = centreOf(el);
    const ahead = (toX - x) * right + (toY - y) * down;
    const aside = Math.abs((toX - x) * down) + Math.abs((toY - y) * right);
    return { el, ahead, cost: ahead + aside * SIDEWAYS_COSTS };
  });
  const [best] = costs.filter(({ ahead }) => ahead > 8).sort((a, b) => a.cost - b.cost);
  return best && best.el;
}

export function bySteps(event, scope) {
  const way = WAYS[event.key];
  if (!way) return;
  const buttons = reachable(scope);
  const from = document.activeElement;
  const next = buttons.includes(from) ? nearest(from, way, buttons) : buttons[0];
  event.preventDefault();
  event.stopPropagation();
  if (next) next.focus();
}
