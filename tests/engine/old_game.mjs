/* The games of 3.3.1, taken from git, so they can be played in Node next to the new engines. */
import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdtempSync, rmSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { isDeepStrictEqual } from 'node:util';
import { inNumbers } from './old_colours.mjs';

export const root = path.resolve(fileURLToPath(import.meta.url), '../../..');
const [OLD_KIT, OLD_CHESS] = ['84e4512', '9b951a4'];

export const world = { random: Math.random, now: 1e12, waiting: [], events: [], last: 0 };

/* A copy of the old web folder that is thrown away at the end. */
export function oldWeb({ chess = false, kit = '' } = {}) {
  const folder = mkdtempSync(path.join(os.tmpdir(), 'khelo-old-'));
  process.on('exit', () => rmSync(folder, { recursive: true, force: true }));
  execFileSync('tar', ['-xf', '-', '-C', '.'], { cwd: folder, input: execFileSync('git', ['archive', chess ? OLD_CHESS : OLD_KIT, 'web'], { cwd: root, maxBuffer: 1e9 }) });
  copyFileSync(path.join(root, 'package.json'), path.join(folder, 'package.json'));
  if (kit) copyFileSync(path.join(root, kit), path.join(folder, 'web/games/kit/kit.js'));
  return file => import(pathToFileURL(path.join(folder, 'web', file)).href);
}

/* Stands in for every element: takes anything, does nothing. */
export const nothing = new Proxy(function nothing() {}, {
  get(target, key) {
    if (key === Symbol.toPrimitive) return () => '';
    if (key === Symbol.iterator) return function* none() {};
    if (key === 'then') return undefined;
    return key === 'length' ? 0 : nothing;
  },
  set: () => true,
  apply: () => nothing,
  construct: () => nothing
});

export const online = {
  active: true,
  changed() {},
  move() {},
  hold() {},
  speak() {},
  event: event => world.events.push(event)
};

export function pretendToBeABrowser() {
  Object.assign(globalThis, {
    matchMedia: () => ({ matches: false, addEventListener() {} }),
    localStorage: { getItem: () => null, setItem() {} },
    HTMLElement: class {},
    customElements: { define() {}, get() {} },
    document: nothing,
    addEventListener() {},
    window: globalThis,
    top: {},
    fetch: async url => ({ text: () => readFile(url, 'utf8') })
  });
  Object.defineProperty(globalThis, 'crypto', { configurable: true, value: { getRandomValues(list) { list[0] = Math.floor(world.random() * 4294967296); return list; } } });
}

/* From here on time only moves when the test says so. */
export function takeOverTime() {
  Date.now = () => world.now;
  globalThis.setInterval = () => 0;
  globalThis.setTimeout = (run, ms = 0) => {
    world.last += 1;
    world.waiting.push({ id: world.last, at: world.now + ms, run });
    return world.last;
  };
  globalThis.clearTimeout = timer => { world.waiting = world.waiting.filter(entry => entry.id !== timer); };
}

export function fireTimer() {
  const next = world.waiting.sort((a, b) => a.at - b.at || a.id - b.id).shift();
  world.now = Math.max(world.now, next.at);
  next.run();
}

export function seeded(seed) {
  let value = (seed * 7919 + 17) % 2147483647;
  return () => {
    value = (value * 48271) % 2147483647;
    return value / 2147483647;
  };
}

export const plain = value => JSON.parse(inNumbers(JSON.stringify(value)));

/* The first thing that differs, in words. */
export function difference(before, after, where = '') {
  if (isDeepStrictEqual(before, after) || (!before && !after)) return '';
  const box = value => value && typeof value === 'object';
  if (!box(before) || !box(after)) return `${where}: ${JSON.stringify(before)} was, ${JSON.stringify(after)} is`;
  const key = [...new Set([...Object.keys(before), ...Object.keys(after)])].find(name => difference(before[name], after[name]));
  return key === undefined ? '' : difference(before[key], after[key], `${where}.${key}`);
}
