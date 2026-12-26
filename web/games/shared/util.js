import { currentTempo } from './tempo.js';

export { ordinal } from './ending.js';

export const REDUCED = matchMedia('(prefers-reduced-motion: reduce)').matches;
export const esc = s => String(s).replace(/[&<>"']/g, ch => '&#' + ch.charCodeAt(0) + ';');
export const sleep = ms => new Promise(resolve => setTimeout(resolve, ms / currentTempo()));
export const asCpu = name => (/cpu/i.test(name) ? name : name + ' (CPU)');
