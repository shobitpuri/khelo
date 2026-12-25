import { matchBars } from './bars.js';

export function createOverlays($, ids, { focus = true } = {}) {
  function open(id) {
    ids.forEach(o => { $(o).hidden = o !== id; });
    matchBars();
    if (!focus || id === 'setup') return;
    const target = $(id).querySelector('.primary');
    if (target) target.focus();
  }

  function hideAll() {
    ids.forEach(o => { $(o).hidden = true; });
    matchBars();
  }

  const anyOpen = () => ids.some(o => !$(o).hidden);

  return { open, hideAll, anyOpen };
}
