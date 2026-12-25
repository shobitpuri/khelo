import { bindSoundButton } from '../games/shared/mute.js';
import { wakeAudio } from '../games/shared/sounds.js';
import { createAnnouncer } from './announce.js';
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

export function isLoaded(id) {
  return !!loaded[id];
}

function styleFiles(id) {
  const table = GAMES[id].kit ? ['shared/widgets.css', 'shared/cards.css', 'kit/table.css'] : ['shared/board.css'];
  return ['shared/label.css', 'shared/host.css', 'shared/play.css', ...table, ...(GAMES[id].styles || []), `${id}/${id}.css`, 'shared/sheets.css'];
}

async function fetchGame(id) {
  const file = path => new URL(`../games/${path}`, import.meta.url);
  const [module, markup, ...styles] = await Promise.all([
    import(file(`${id}/${id}.js`).href),
    readText(file(GAMES[id].kit ? 'kit/kit.html' : `${id}/${id}.html`)),
    ...styleFiles(id).map(path => readText(file(path)))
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

function shareMoments(ctx) {
  const online = ctx.online || { active: false, changed() {}, move() {}, hold() {}, event() {} };
  const tellOthers = online.event;
  if (!online.device && !online.table) {
    online.event = event => {
      ctx.announce(event);
      tellOthers(event);
    };
  }
  if (online.active && !online.table) wakeAudio();
  ctx.online = online;
}

export function mountGame(host, id, ctx) {
  const game = loaded[id];
  if (!game) throw new Error(`${id} is not loaded yet`);
  const root = host.attachShadow({ mode: 'open' });
  root.innerHTML = `<style>${game.css}</style>${game.markup}`;
  dressSheets(root, id);
  ctx.announce = createAnnouncer(root, id, () => ctx.active() && !(ctx.online && ctx.online.table));
  shareMoments(ctx);
  bindSoundButton(root.getElementById('soundBtn'));
  game.module.mount(root, ctx);
  ctx.boot();
  return root;
}
