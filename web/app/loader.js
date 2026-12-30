import { createLesson } from '../games/shared/lesson.js';
import { bindSoundButton } from '../games/shared/mute.js';
import { addSpeedButton } from '../games/shared/pace.js';
import { createAnnouncer } from './announce.js';
import { tableHere } from '../engine/here.js';
import { GAMES } from './registry.js';
import { dressSheets } from './sheets.js';

const loading = {};
const loaded = {};

export function loadGame(id) {
  if (!loading[id]) {
    loading[id] = fetchGame(id);
    loading[id].catch(() => { delete loading[id]; });
  }
  return loading[id];
}

export function loadAllGames() {
  return Promise.all(Object.keys(GAMES).map(loadGame));
}

export const engineOf = id => loaded[id].engine;

export function isLoaded(id) {
  return !!loaded[id];
}

function styleFiles(id) {
  const table = GAMES[id].kit ? ['shared/widgets.css', 'shared/cards.css', 'kit/table.css'] : ['shared/board.css'];
  return ['shared/label.css', 'shared/host.css', 'shared/play.css', ...table, ...(GAMES[id].styles || []), `${id}/${id}.css`, 'shared/sheets.css'];
}

async function fetchGame(id) {
  const file = path => new URL(`../games/${path}`, import.meta.url);
  const [rules, module, lesson, lessonLook, markup, ...styles] = await Promise.all([
    import(file(`${id}/engine.js`).href),
    import(file(`${id}/${id}.js`).href),
    import(file(`${id}/lesson.js`).href),
    readText(file('shared/lesson.css')),
    readText(file(GAMES[id].kit ? 'kit/kit.html' : `${id}/${id}.html`)),
    ...styleFiles(id).map(path => readText(file(path)))
  ]);
  if (module.preload) await module.preload();
  loaded[id] = { module, markup, css: styles.join('\n'), engine: rules.engine, lesson: { scenes: lesson.scenes, look: lessonLook } };
  return loaded[id];
}

/* The lesson of a loaded game, wherever it is shown. */
export function lessonFor(id, options) {
  const { css, lesson } = loaded[id];
  return createLesson({ css: `${css}\n${lesson.look}`, scenes: lesson.scenes, ...options });
}

async function readText(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Could not load ${url}`);
  return response.text();
}

export function mountGame(host, id, ctx) {
  const game = loaded[id];
  if (!game) throw new Error(`${id} is not loaded yet`);
  const root = host.attachShadow({ mode: 'open' });
  root.innerHTML = `<style>${game.css}</style>${game.markup}`;
  dressSheets(root, id, options => lessonFor(id, options));
  ctx.announce = createAnnouncer(root, id, ctx.active);
  ctx.root = root;
  ctx.table = ctx.table ? ctx.table(ctx) : tableHere(game.engine, ctx);
  bindSoundButton(root.getElementById('soundBtn'));
  addSpeedButton(root, ctx);
  game.module.mount(root, ctx);
  ctx.boot();
  return root;
}
