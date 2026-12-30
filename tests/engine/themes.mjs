/* Every colour has a name in themes.css, every theme gives each name a value, and text stays easy to read. */
import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const WEB = fileURLToPath(new URL('../../web/', import.meta.url));
const css = fs.readFileSync(path.join(WEB, 'app/themes.css'), 'utf8');
/* Drawn with their own colours: wood, fire, and the pictures of Business. */
const OWN_COLOURS = ['matchstick.js', 'flame.js', 'match.js', 'places.js', 'results.js', 'parts.js', 'parts.html', 'themes.css', 'qrcode.js'];

function namesIn(selector) {
  const [, body] = css.split(`${selector}{\n`);
  return Object.fromEntries([...body.split('\n}')[0].matchAll(/--([\w-]+):([^;]+)/g)].map(([, name, value]) => [name, value.trim()]));
}

const themes = { matchbox: namesIn(':root,[data-theme=matchbox]'), kulfi: namesIn('[data-theme=kulfi]'), slate: namesIn('[data-theme=slate]') };
const names = Object.keys(themes.matchbox);

for (const theme in themes) assert.deepEqual(Object.keys(themes[theme]), names, `${theme} names every colour`);

function filesIn(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap(entry => (entry.isDirectory() ? filesIn(path.join(dir, entry.name)) : [path.join(dir, entry.name)]));
}

const files = filesIn(WEB).filter(file => /\.(css|js|html)$/.test(file)).map(file => ({ file: path.relative(WEB, file), text: fs.readFileSync(file, 'utf8') }));
const everything = files.map(({ text }) => text).join('\n');
const defined = new Set([...everything.matchAll(/--([\w-]+)\s*['"]?\s*[:,]/g)].map(([, name]) => name));
const shared = new Map(names.filter(name => /^#/.test(themes.matchbox[name])).map(name => [themes.matchbox[name], name]));

for (const { file, text } of files) {
  for (const [, name] of text.matchAll(/--([\w-]+):var\(--\1\)/g)) assert.fail(`${file}: --${name} points at itself`);
  for (const [, name] of text.matchAll(/var\(--([a-z][\w-]*)\)/g)) assert.ok(defined.has(name), `${file}: --${name} has no value`);
  if (OWN_COLOURS.includes(path.basename(file))) continue;
  for (const line of text.split('\n')) {
    if (/theme-color|tooOld|var bars/.test(line)) continue;
    for (const [hex] of line.matchAll(/#[0-9a-f]{6}\b/gi)) assert.ok(!shared.has(hex.toLowerCase()), `${file}: write var(--${shared.get(hex.toLowerCase())}) for ${hex}`);
  }
}

function brightness(hex) {
  const [r, g, b] = [1, 3, 5].map(at => parseInt(hex.slice(at, at + 2), 16) / 255).map(v => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return r * 0.2126 + g * 0.7152 + b * 0.0722;
}

function contrast(a, b) {
  const [light, dark] = [brightness(a), brightness(b)].sort((x, y) => y - x);
  return (light + 0.05) / (dark + 0.05);
}

const LABELS = ['red', 'teal', 'navy', 'rani', 'leaf'];
const PAIRS = [
  ['ink', 'paper'], ['ink', 'card'], ['ink', 'paper-2'], ['muted', 'paper'], ['muted-2', 'paper'], ['alert', 'paper'], ['on-gold', 'gold'], ['on-red', 'red'], ['on-red', 'leaf'],
  ['on-main', 'main'], ['on-go-dark', 'go-dark'], ['on-go-gold', 'go-gold'], ['on-label-gold', 'label-gold'], ['on-label-gold', 'page-gold'], ['on-field', 'field-gold'],
  ...LABELS.flatMap(colour => [['on-label-dark', `label-${colour}`], ['on-label-dark', `page-${colour}`], ['on-field', `field-${colour}`]]),
  ['ink', 'glow'], ['ink', 'word2'], ['ink', 'letter2'], ['ink', 'row-red'], ['ink', 'row-yellow'], ['ink', 'row-green'], ['ink', 'row-blue'], ['ink', 'row-orange'], ['crd-ink', 'crd-paper'], ...Array.from({ length: 9 }, (_, k) => ['ink', `area-${k + 1}`])
];

for (const theme in themes) {
  for (const [text, behind] of PAIRS) {
    const ratio = contrast(themes[theme][text], themes[theme][behind]);
    assert.ok(ratio >= 4.5, `${theme}: ${text} on ${behind} is ${ratio.toFixed(1)}, below 4.5`);
  }
  assert.ok(contrast(themes[theme]['qr-ink'], themes[theme]['qr-paper']) > 12, `${theme}: a camera can read the code`);
  assert.ok(brightness(themes[theme]['qr-ink']) < brightness(themes[theme]['qr-paper']), `${theme}: the code is dark on light`);
}

/* The phone's bars have their colour before any stylesheet is there. */
const [, bars] = fs.readFileSync(path.join(WEB, 'index.html'), 'utf8').match(/var bars = \{(.*)\}/);
for (const theme of ['kulfi', 'slate']) assert.ok(bars.includes(`${theme}: '${themes[theme]['field-red']}'`), `${theme}: the first colour of the bars is the page's`);

console.log(`PASS ${names.length} colours, three themes, ${PAIRS.length} pairs easy to read in each`);
