/* One element per piece, so a piece that moves glides there and a piece that is taken leaves. */

const LEAVES_MS = 280;

export function createPieces(box) {
  const pieces = new Map();

  function make(key) {
    const el = document.createElement('button');
    el.type = 'button';
    el.dataset.key = key;
    box.appendChild(el);
    pieces.set(key, { el, html: '' });
    return pieces.get(key);
  }

  function leave(key, { el }) {
    pieces.delete(key);
    el.disabled = true;
    el.classList.add('gone');
    setTimeout(() => el.remove(), LEAVES_MS);
  }

  /* items: { key, x, y, z, html, name, kind }, with x and y as CSS lengths. */
  function show(items) {
    const wanted = new Set(items.map(({ key }) => String(key)));
    for (const [key, piece] of pieces) if (!wanted.has(key)) leave(key, piece);
    for (const { key, x, y, z = 0, html, name = '', kind = '', off = false } of items) {
      const piece = pieces.get(String(key)) || make(String(key));
      const { el } = piece;
      el.style.left = x;
      el.style.top = y;
      el.style.zIndex = z;
      el.className = kind;
      el.disabled = off;
      if (name) el.setAttribute('aria-label', name);
      if (piece.html !== html) {
        el.innerHTML = html;
        piece.html = html;
      }
    }
  }

  return {
    show,
    at: key => (pieces.get(String(key)) || {}).el,
    clear() {
      pieces.forEach(({ el }) => el.remove());
      pieces.clear();
    }
  };
}

/* No, that one can't. Moves what is inside the piece: the piece itself may be placed with translate. */
export function shake(el) {
  if (el) el.firstElementChild.animate({ translate: ['0', '-3px', '3px', '-2px', '0'] }, { duration: 220 });
}
