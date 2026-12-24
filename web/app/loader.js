import { addPaceField } from '../games/shared/pace.js';
import { GAMES } from './registry.js';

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

export function isLoaded(id) {
  return !!loaded[id];
}

async function fetchGame(id) {
  const folder = new URL(`../games/${id}/`, import.meta.url);
  const kit = new URL('../games/kit/', import.meta.url);
  const shared = new URL('../games/shared/host.css', import.meta.url);
  const markupUrl = GAMES[id].kit ? new URL('kit.html', kit) : new URL(`${id}.html`, folder);
  const setup = new URL('../games/shared/setup.css', import.meta.url);
  const widgets = new URL('../games/shared/widgets.css', import.meta.url);
  const cards = new URL('../games/shared/cards.css', import.meta.url);
  const styleUrls = GAMES[id].kit ? [setup, new URL('kit.css', kit), widgets, cards] : [setup];
  const header = new URL('../games/shared/header.css', import.meta.url);
  styleUrls.push(new URL(`${id}.css`, folder), shared, header);
  const [module, markup, ...styles] = await Promise.all([
    import(new URL(`${id}.js`, folder).href),
    readText(markupUrl),
    ...styleUrls.map(readText)
  ]);
  if (module.preload) await module.preload();
  loaded[id] = { module, markup, css: styles.join('\n') };
  return loaded[id];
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
  game.module.mount(root, ctx);
  addPaceField(root);
  ctx.boot();
  return root;
}
