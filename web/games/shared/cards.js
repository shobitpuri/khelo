import { esc } from './util.js';

const COURTS = ['J', 'Q', 'K'];

function kindOf(desc) {
  const kinds = [];
  if (desc.colr) kinds.push('colr');
  if (desc.wild) kinds.push('wild');
  if (!desc.colr && COURTS.includes(desc.t)) kinds.push('court');
  if (String(desc.s).length > 1) kinds.push('wide');
  return kinds.join(' ');
}

function centreHtml(desc) {
  if (desc.colr) return `<span class="pip"><span>${esc(desc.s)}</span></span>`;
  if (COURTS.includes(desc.t)) return `<span class="pip"><b>${esc(desc.t)}</b><i>${esc(desc.s)}</i></span>`;
  return `<span class="pip">${esc(desc.s)}</span>`;
}

export function cardHtml(desc, extra = '') {
  if (!desc) return `<span class="crd back ${extra}"><i></i></span>`;
  const index = desc.colr ? `<b>${esc(desc.t)}</b>` : `<b>${esc(desc.t)}</b><i>${esc(desc.s)}</i>`;
  const id = desc.id ? ` data-id="${esc(desc.id)}"` : '';
  return `<span class="crd ${kindOf(desc)} ${extra}"${id} style="--bg:${desc.bg};--ink2:${desc.c}"><span class="ix">${index}</span>${centreHtml(desc)}<span class="ix ix2">${index}</span></span>`;
}
