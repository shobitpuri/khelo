() => {
  const vw = innerWidth;
  const phone = vw < 600;
  const found = [];
  const all = [];

  function walk(node) {
    for (const el of node.children) {
      all.push(el);
      if (el.shadowRoot) walk(el.shadowRoot);
      walk(el);
    }
  }
  walk(document.body);

  function visible(el) {
    if (!el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true, contentVisibilityAuto: true })) return false;
    if (el.closest('details:not([open]) > :not(summary)')) return false;
    if (el.getAnimations().some(a => a.playState === 'running')) return false;
    const r = el.getBoundingClientRect();
    return r.width > 1 && r.height > 1;
  }

  function kindOf(el) {
    const first = typeof el.className === 'string' ? el.className.split(/\s+/)[0] : '';
    return el.tagName + '.' + first;
  }

  function inGrid(el) {
    if (el.closest('.cwkeys')) return true;
    const parent = el.parentNode;
    if (!parent || !parent.children) return false;
    const kids = [...parent.children];
    if (kids.filter(c => kindOf(c) === kindOf(el)).length >= 9) return true;
    const box = parent instanceof ShadowRoot ? parent.host : parent;
    return getComputedStyle(box).display === 'grid' && kids.filter(c => c.tagName === el.tagName).length >= 9;
  }

  const isControl = el => el.matches('button, a[href], input, select, [role=button]');

  function topLayer(list) {
    const area = innerWidth * innerHeight;
    const layers = list.filter(el => {
      const style = getComputedStyle(el);
      if (style.position !== 'fixed' || style.pointerEvents === 'none' || !el.children.length) return false;
      const r = el.getBoundingClientRect();
      return r.width * r.height > area * 0.9;
    });
    return layers[layers.length - 1] || null;
  }

  function hiddenUp(el) {
    let node = el;
    while (node) {
      if (node.nodeType === 1) {
        if (node.hidden) return true;
        const style = getComputedStyle(node);
        if (style.display === 'none' || style.visibility === 'hidden') return true;
      }
      node = node.parentNode || node.host;
    }
    return false;
  }

  function name(el) {
    const id = el.id ? '#' + el.id : '';
    const cls = typeof el.className === 'string' && el.className.trim() ? '.' + el.className.trim().split(/\s+/).slice(0, 2).join('.') : '';
    const text = (el.textContent || el.getAttribute('aria-label') || '').trim().replace(/\s+/g, ' ').slice(0, 40);
    let host = el.getRootNode().host;
    const where = host ? `${host.id || host.className} ` : '';
    return `${where}${el.tagName.toLowerCase()}${id}${cls}${text ? ` "${text}"` : ''}`;
  }

  function report(kind, el, detail, other) {
    const r = el.getBoundingClientRect();
    found.push({ kind, el: name(el), detail, other: other ? name(other) : '', box: [r.left, r.top, r.width, r.height].map(Math.round) });
  }

  /* Banners and notes pass by, over everything. */
  const passing = el => !!el.closest('.bigmoment, .toast, .stamped, .confetti, .gamebody .ask');
  const visibleAll = all.filter(el => !hiddenUp(el) && visible(el) && !passing(el));
  const layer = topLayer(visibleAll);
  const shown = layer ? visibleAll.filter(el => layer.contains(el)) : visibleAll;
  const bars = shown.filter(el => /sticky|fixed/.test(getComputedStyle(el).position) && el !== layer);
  const barOf = el => bars.find(bar => bar.contains(el)) || null;
  const inScroller = el => shown.some(box => box !== el && box.contains(el) && /auto|scroll/.test(getComputedStyle(box).overflowX) && box.scrollWidth > box.clientWidth);
  const scrollBoxes = shown.filter(el => el !== layer && /auto|scroll/.test(getComputedStyle(el).overflowY) && el.scrollHeight > el.clientHeight + 2);
  const scrollBoxOf = el => scrollBoxes.find(box => box !== el && box.contains(el)) || null;
  const scrolledAway = el => {
    const box = scrollBoxOf(el);
    if (!box) return false;
    const edge = box.getBoundingClientRect();
    const r = el.getBoundingClientRect();
    return r.bottom > edge.bottom + 1 || r.top < edge.top - 1;
  };
  const acrossScroll = (a, b) => scrollBoxOf(a) !== scrollBoxOf(b) && (scrolledAway(a) || scrolledAway(b));
  const acrossBar = (a, b) => barOf(a) !== barOf(b) || acrossScroll(a, b);

  if (document.scrollingElement.scrollWidth > vw + 1) {
    found.push({ kind: 'sideways-scroll', el: 'page', detail: `${document.scrollingElement.scrollWidth}px wide in a ${vw}px window`, other: '', box: [0, 0, 0, 0] });
  }

  const textual = shown.filter(el => [...el.childNodes].some(n => n.nodeType === 3 && n.textContent.trim()));

  for (const el of textual) {
    const style = getComputedStyle(el);
    const clips = /hidden|clip/.test(style.overflowX) || style.textOverflow === 'ellipsis';
    if (clips && el.scrollWidth > el.clientWidth + 2) report('text-cut-off', el, `${el.scrollWidth}px of text in ${el.clientWidth}px`);
    const r = el.getBoundingClientRect();
    if ((r.right > vw + 1 || r.left < -1) && !inScroller(el)) report('off-screen', el, `spans ${Math.round(r.left)} to ${Math.round(r.right)}`);
  }

  for (const el of textual) {
    for (const node of el.childNodes) {
      if (node.nodeType !== 3) continue;
      const text = node.textContent;
      const words = text.matchAll(/[A-Za-z\u00C0-\u024F]{3,}/g);
      for (const word of words) {
        const range = document.createRange();
        range.setStart(node, word.index);
        range.setEnd(node, word.index + word[0].length);
        const lines = new Set([...range.getClientRects()].filter(q => q.width > 0).map(q => Math.round(q.top)));
        if (lines.size > 1) report('word-broken', el, `"${word[0]}" is split across lines`);
      }
    }
  }

  const controls = shown.filter(el => el.matches('button, a[href], input, select, textarea, [role=button]'));
  const PILES = '.board, .hand, .phhand, .mjboard, .sotable, .tptoy';
  const sameHand = (a, b) => !!a.closest(PILES) && a.closest(PILES) === b.closest(PILES);
  for (let i = 0; i < controls.length; i++) {
    const a = controls[i];
    const ra = a.getBoundingClientRect();
    if (phone && !a.matches('input') && (ra.width < 40 || ra.height < 40) && !inGrid(a) && !a.closest('svg')) report('small-target', a, `${Math.round(ra.width)}×${Math.round(ra.height)}px`);
    if (ra.right > vw + 1 && !inScroller(a)) report('off-screen', a, `ends at ${Math.round(ra.right)}px`);
    for (let j = i + 1; j < controls.length; j++) {
      const b = controls[j];
      if (a.contains(b) || b.contains(a) || acrossBar(a, b) || sameHand(a, b)) continue;
      const rb = b.getBoundingClientRect();
      const w = Math.min(ra.right, rb.right) - Math.max(ra.left, rb.left);
      const h = Math.min(ra.bottom, rb.bottom) - Math.max(ra.top, rb.top);
      if (w > 2 && h > 2) report('overlap', a, `${Math.round(w)}×${Math.round(h)}px overlap`, b);
    }
  }

  const scroller = [document.scrollingElement, ...shown].find(el => el.scrollHeight > el.clientHeight + 4 && /auto|scroll/.test(getComputedStyle(el).overflowY) || el === document.scrollingElement && el.scrollHeight > innerHeight + 4);
  const atEnd = !scroller || scroller.scrollTop + scroller.clientHeight >= scroller.scrollHeight - 2;
  if (atEnd) {
    for (const bar of bars) {
      const rb = bar.getBoundingClientRect();
      if (rb.top < innerHeight / 2) continue;
      for (const c of controls) {
        if (bar.contains(c) || barOf(c)) continue;
        const rc = c.getBoundingClientRect();
        if (rc.bottom > rb.top + 2 && rc.top < rb.bottom && rc.right > rb.left && rc.left < rb.right) report('hidden-behind-bar', c, 'still covered at the end of the page', bar);
      }
    }
  }

  /* A game never scrolls: whatever is below the edge, or outside its own box, is lost. */
  const inGame = document.documentElement.classList.contains('playing') && !layer;
  const FREE = 'svg *, .crd *, .cube, .cube *, .stamped, .tag, .badge, .toast, .confetti *, .bigmoment, .bigmoment *, .face, khelo-match, khelo-match *, .zboard *, .soboard *, .mjboard *, .tptoy *';
  const BOXES = '.center, .panel, .seat, .player, .dock, .status, .zcard, .deed, .card, .bar';
  if (inGame) {
    const table = shown.filter(el => el.closest('.gamebody') && !el.closest('.overlay') && !el.matches(FREE));
    const scrolls = el => shown.some(box => box !== el && box.contains(el) && /auto|scroll/.test(getComputedStyle(box).overflowY));
    for (const el of table.filter(el => isControl(el) || textual.includes(el) || el.matches(BOXES))) {
      const r = el.getBoundingClientRect();
      if ((r.bottom > innerHeight + 1 || r.top < -1) && !scrolls(el)) report('below-the-edge', el, `spans ${Math.round(r.top)} to ${Math.round(r.bottom)} in ${innerHeight}px`);
    }
    for (const box of table.filter(el => el.matches(BOXES))) {
      const edge = box.getBoundingClientRect();
      for (const el of table) {
        if (el === box || !box.contains(el) || el.closest(BOXES) !== box && el.parentElement?.closest(BOXES) !== box || scrolls(el)) continue;
        const r = el.getBoundingClientRect();
        const out = Math.max(edge.top - r.top, r.bottom - edge.bottom, edge.left - r.left, r.right - edge.right);
        if (out > (el.id === 'stext' ? 6 : 3) && (isControl(el) || textual.includes(el))) report('out-of-its-box', el, `${Math.round(out)}px outside`, box);
      }
    }
    /* Nothing may lie on a player's name. A card flying past is fine. */
    const isMoving = el => !!el && (el.getAnimations().length > 0 || isMoving(el.parentElement));
    for (const name of all.filter(el => el.matches('.seat b, .pname'))) {
      const words = [...name.childNodes].find(node => node.nodeType === 3 && node.textContent.trim());
      if (!words) continue;
      const letters = document.createRange();
      letters.selectNodeContents(words);
      const box = letters.getBoundingClientRect();
      const top = name.getRootNode().elementFromPoint(box.left + Math.min(box.width, 40) / 2, box.top + box.height / 2);
      if (box.width && top && top !== name && !top.contains(name) && !isMoving(top)) report('name-covered', name, `by ${top.className || top.tagName}`);
    }
    /* Numbers in a grid may touch, but not run into each other. */
    for (const cell of all.filter(el => el.matches('.nums span'))) {
      const text = document.createRange();
      text.selectNodeContents(cell);
      const [wide, room] = [text.getBoundingClientRect().width, cell.getBoundingClientRect().width];
      if (!wide || wide < room - 3) continue;
      report('numbers-squeezed', cell, `${Math.round(wide)}px in ${Math.round(room)}px`);
      break;
    }
    const areas = table.filter(el => el.matches('.center, .panel, .seat, .player, .dock, .board, .bboard, .cboard, .pboard, .wboard, .c4board, #star') );
    areas.forEach((a, i) => areas.slice(i + 1).forEach(b => {
      if (a.contains(b) || b.contains(a)) return;
      const [ra, rb] = [a.getBoundingClientRect(), b.getBoundingClientRect()];
      const w = Math.min(ra.right, rb.right) - Math.max(ra.left, rb.left);
      const h = Math.min(ra.bottom, rb.bottom) - Math.max(ra.top, rb.top);
      if (w > 3 && h > 3) report('areas-overlap', a, `${Math.round(w)}×${Math.round(h)}px`, b);
    }));
  }

  const labels = {};
  for (const el of controls.filter(c => c.matches('button, [role=button], a[href]'))) {
    const label = (el.textContent || '').trim().replace(/\s+/g, ' ');
    if (label.length < 3 || inGrid(el) || el.closest('.seg, .setwords, .kind, .sw, .hand, .phhand')) continue;
    const scope = el.getRootNode();
    const key = label.toLowerCase();
    labels[key] = labels[key] || [];
    labels[key].push({ el, scope });
  }
  for (const key in labels) {
    const list = labels[key];
    if (list.length > 1 && list.some((x, k) => k > 0 && x.scope === list[0].scope)) report('same-label-twice', list[0].el, `${list.length} buttons say "${key}"`, list[1].el);
  }

  /* Halfway through a game only what really looks wrong counts, and a low screen may be tighter. */
  const midGame = !!window.__midGame;
  const TEXT_GAP = midGame ? innerHeight < 460 ? 1.5 : 3.5 : 7.5;
  const BOX_GAP = midGame ? innerHeight < 460 ? 2.5 : 4 : 5.5;
  const PACKED = 'table *, .wboard *, .log *, li, .tag, .face, .die *, .hd';

  const solid = el => {
    const s = getComputedStyle(el);
    const bg = s.backgroundColor;
    const hasBg = bg && bg !== 'transparent' && !/rgba\(.*, 0\)$/.test(bg);
    const hasBorder = parseFloat(s.borderTopWidth) > 0 && s.borderTopStyle !== 'none';
    return hasBg || hasBorder || s.backgroundImage !== 'none';
  };
  const boxes = shown.filter(el => {
    const r = el.getBoundingClientRect();
    return r.width * r.height > 1200 && r.width < vw * 0.98 && solid(el) && !el.matches('input, svg *, i, b, span.sq, .cell, .swatch, .swatch *, .crd *');
  });
  const blocks = shown.filter(el => {
    const r = el.getBoundingClientRect();
    return r.height > 12 && (solid(el) || textual.includes(el)) && !el.matches('svg *, .crd *');
  });
  for (const a of boxes) {
    const ra = a.getBoundingClientRect();
    for (const b of blocks) {
      if (a === b || a.contains(b) || b.contains(a) || acrossBar(a, b)) continue;
      if (midGame && (a.matches(PACKED) || b.matches(PACKED) || a.closest('.hand .sel'))) continue;
      if (a.matches('.s-tray, .s-sleeve') && b.matches('.s-tray, .s-sleeve')) continue;
      if (a.closest('.deed') && a.closest('.deed') === b.closest('.deed')) continue;
      const rb = b.getBoundingClientRect();
      const across = Math.min(ra.right, rb.right) - Math.max(ra.left, rb.left);
      if (across < 20) continue;
      const below = rb.top - ra.bottom;
      const above = ra.top - rb.bottom;
      const gap = below >= -1 ? below : above >= -1 ? above : null;
      const gridded = getComputedStyle(a.parentNode instanceof ShadowRoot ? a.parentNode.host : a.parentNode).display === 'grid' || inGrid(a) || inGrid(b);
      if (gap !== null && gap < BOX_GAP && a.parentNode === b.parentNode && !gridded) report('touching', a, `${Math.max(0, Math.round(gap))}px gap`, b);
      else if (gap !== null && gap < (a.matches('.crd') ? midGame ? -0.5 : 2 : TEXT_GAP) && textual.includes(b) && !inGrid(a) && !(isControl(a) && isControl(b))) report('text-touching-box', b, `${Math.max(0, Math.round(gap))}px from the box`, a);
    }
  }

  const seen = new Set();
  return found.filter(f => {
    const key = `${f.kind}|${f.el}|${f.other}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}
