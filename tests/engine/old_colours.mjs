/* 3.3.1 wrote its colours as numbers: the names back to today's Matchbox values. */
import { readFileSync } from 'node:fs';

const css = readFileSync(new URL('../../web/app/themes.css', import.meta.url), 'utf8');
const [matchbox] = css.split('[data-theme=kulfi]');
const VALUES = Object.fromEntries([...matchbox.matchAll(/--([\w-]+):(#[0-9a-f]{6})/g)].map(([, name, hex]) => [name, hex]));

export const inNumbers = text => text.replace(/var\(--([\w-]+)\)/g, (name, key) => VALUES[key] || name);
