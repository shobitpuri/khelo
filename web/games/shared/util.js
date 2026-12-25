import { currentTempo } from './tempo.js';

export const REDUCED = matchMedia('(prefers-reduced-motion: reduce)').matches;
export const esc = s => String(s).replace(/[&<>"']/g, ch => '&#' + ch.charCodeAt(0) + ';');
export const ordinal = n => n + (['th', 'st', 'nd', 'rd'][n] || 'th');
export const sleep = ms => new Promise(resolve => setTimeout(resolve, ms / currentTempo()));
export const asCpu = name => (/cpu/i.test(name) ? name : name + ' (CPU)');
