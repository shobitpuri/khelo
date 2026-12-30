import { LABELS, labelArt } from '/app/labels.js';
import { GAMES } from '/app/registry.js';
import { glanceText } from '/engine/glance.js';
import { daysPlot, esc, hoursPlot, nice } from './charts.js';

/* The back room: what goes on now, every few seconds, and the numbers, every minute. */

const { route } = document.body.dataset;
const LIVE_MS = 5000;
const NUMBERS_MS = 60000;
const MOST_TABLES = 8;
const MOST_FEED = 6;
const LEVELS = ['', 'Easy', 'Medium', 'Hard'];
const HOWS = { one: 'One screen', own: 'Own devices', big: 'Big screen' };
const HOW_COLOURS = { one: 'var(--p-blue)', own: 'var(--p-orange)', big: 'var(--p-green)' };
const DEVICES = { phone: 'Phone', tablet: 'Tablet', laptop: 'Laptop', tv: 'TV' };
const PERIODS = { 1: 'today', 7: 'in the last 7 days', 30: 'in the last 30 days' };
const FEW = 'Nothing to show yet.';

const $ = id => document.getElementById(id);
let range = 1;

/* ---------- words ---------- */

const plural = (count, one, many) => `${count} ${count === 1 ? one : many}`;
const percent = part => `${Math.round(part * 100)}%`;
const titleOf = id => esc(GAMES[id] ? GAMES[id].title : id);
const dateOf = day => new Date(`${day}T00:00:00Z`);
const shortDate = day => dateOf(day).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const longDate = day => dateOf(day).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', timeZone: 'UTC' });
const weekday = day => dateOf(day).toLocaleDateString('en-GB', { weekday: 'long', timeZone: 'UTC' });

function ago(ms) {
  if (ms < 60000) return 'now';
  return nice(ms / 1000).replace(/ h .*/, ' h');
}

function label(id, size) {
  const colour = LABELS[id].colour;
  const accent = colour === 'gold' ? 'var(--accent-gold)' : 'var(--gold)';
  return `<span class="label" style="--size:${size}px;--label:var(--label-${colour});--accent:${accent}">${labelArt(id)}</span>`;
}

const tipOf = (title, ...lines) => `data-tip="${esc([title, ...lines].join('|'))}"`;

/* ---------- right now ---------- */

function tableHtml({ game, how, people, cpus, level, since, seen, places }) {
  const against = cpus ? `, ${plural(cpus, 'CPU', 'CPUs')}${level ? ` on ${LEVELS[level]}` : ''}` : '';
  return `<li class="table">${label(game, 44)}<div><b>${titleOf(game)}</b><small>${esc(glanceText(game, seen))}</small></div>
    <small><b>${plural(people, 'player', 'players')}${against}</b>${HOWS[how]}, ${esc(places.join(' and '))}</small><time>${nice(since)}</time></li>`;
}

function newsHtml({ at, what, game, place, people, since }, now) {
  const story = what === 'start' ? `new game, ${plural(people, 'player', 'players')}` : `finished in ${nice(since)}`;
  return `<li><time>${ago(now - at)}</time><span><b>${titleOf(game)}:</b> ${story}, ${esc(place)}</span></li>`;
}

function renderLive({ now, tables, feed }) {
  const players = tables.reduce((sum, { people }) => sum + people, 0);
  const more = tables.length - MOST_TABLES;
  const list = tables.length ? tables.slice(0, MOST_TABLES).map(tableHtml).join('') : '<li>Games show up here as soon as somebody plays.</li>';
  $('live').classList.toggle('quiet', !players);
  $('live').innerHTML = `
    <div class="now"><strong>${players}</strong><span><i class="pulse"></i>playing right now${tables.length ? `<br>in ${plural(tables.length, 'game', 'games')}` : ''}</span></div>
    <ul class="tables">${list}${more > 0 ? `<li class="more">and ${plural(more, 'more game', 'more games')}</li>` : ''}</ul>
    <div class="feed"><h2>Just happened</h2>${feed.length ? `<ol>${feed.slice(0, MOST_FEED).map(news => newsHtml(news, now)).join('')}</ol>` : `<p>${FEW}</p>`}</div>`;
}

/* ---------- the numbers ---------- */

const card = (size, title, sub, inside) => `<section class="card ${size}"><h2>${title}</h2>${sub ? `<p>${sub}</p>` : ''}${inside}</section>`;
const orEmpty = (list, inside) => (list.length ? inside : `<p class="empty">${FEW}</p>`);

function change(now, before, words) {
  if (before === null || now === null) return `<em>${words.none}</em>`;
  if (Math.abs(now - before) < words.same) return `<em>${words.equal}</em>`;
  const more = now > before;
  return `<em class="${more ? 'up' : 'down'}">${more ? '▲' : '▼'} ${words.text(Math.abs(now - before), more)}</em>`;
}

const tile = (title, value, note) => `<section class="card quarter tile"><h2>${title}</h2><strong>${value}</strong>${note}</section>`;

function tilesHtml({ played, visit, people, back, time }) {
  const usual = range === 1 ? `a usual ${weekday(time.day)} by now` : `the ${range} days before`;
  const none = range === 1 ? `No ${weekday(time.day)} to compare with yet` : 'Nothing to compare with yet';
  const than = more => (more ? 'more' : 'less');
  return [
    tile(`Time played ${range === 1 ? 'today' : ''}`, nice(played.seconds), change(played.seconds, played.before || null, {
      none, same: 60, equal: `Same as ${usual}`, text: (gap, more) => `${nice(gap)} ${than(more)} than ${usual}`
    })),
    tile('A visit lasts', visit.seconds === null ? '–' : nice(visit.seconds), change(visit.seconds, visit.before, {
      none: 'Nothing to compare with yet', same: 30, equal: 'Same as before', text: (gap, more) => `${nice(gap)} ${more ? 'longer' : 'shorter'} than ${range === 1 ? 'yesterday' : 'before'}`
    })),
    tile(`Devices ${range === 1 ? 'today' : ''}`, people.count, `<em>${people.fresh ? `${people.fresh} of them new` : 'None of them new'}</em>`),
    tile('Came back a week later', back.share === null ? '–' : percent(back.share), change(back.share, back.before, {
      none: back.share === null ? 'Needs two full weeks of play' : 'Nothing to compare with yet', same: 0.01, equal: 'Same as the week before', text: (gap, more) => `${plural(Math.round(gap * 100), 'point', 'points')} ${than(more)} than the week before`
    }))
  ].join('');
}

function row({ columns, name, share, value, tip, art = '', extra = '', odd = false }) {
  return `<li class="row${odd ? ' odd' : ''}" style="--columns:${columns};--share:${(share * 100).toFixed(1)}%" ${tip}>${art}<b>${name}</b><span class="track"><i></i></span><em>${value}</em>${extra}</li>`;
}

function mostPlayed({ games }) {
  const played = games.filter(({ seconds }) => seconds).slice(0, 10);
  const rows = played.map(({ id, seconds, starts }) => row({
    columns: '30px minmax(0,9.4em) minmax(0,1fr) 4.4em', art: label(id, 30), name: titleOf(id), share: seconds / played[0].seconds, value: nice(seconds),
    tip: tipOf(GAMES[id].title, `${nice(seconds)} played`, plural(starts, 'game started', 'games started'))
  }));
  return card('five', 'What they play the most', `Time ${PERIODS[range]}.`, orEmpty(rows, `<ul class="bars">${rows.join('')}</ul>`));
}

function finished({ games }) {
  const started = games.filter(({ starts }) => starts).map(game => ({ ...game, share: game.ends / game.starts })).sort((a, b) => a.share - b.share).slice(0, 10);
  const rows = started.map(({ id, share, starts, ends, takes }) => row({
    columns: '30px minmax(0,8em) minmax(0,1fr) 3em', art: label(id, 30), name: titleOf(id), share, value: percent(share), odd: starts >= 10 && share < 0.4,
    tip: tipOf(GAMES[id].title, `${ends} of ${plural(starts, 'game', 'games')} finished`, ...(takes ? [`a game takes ${nice(takes)}`] : []))
  }));
  return card('third', 'Games they finish', 'A low number often means too long, too hard or unclear.', orEmpty(rows, `<ul class="bars">${rows.join('')}</ul>`));
}

function shares(list, names, colours = null) {
  const all = list.reduce((sum, [, seconds]) => sum + seconds, 0);
  const shown = list.filter(([, seconds]) => seconds).sort((a, b) => b[1] - a[1]);
  const stack = colours ? `<div class="stack" aria-hidden="true">${shown.map(([name, seconds]) => `<i style="--share:${seconds};--c:${colours[name]}"></i>`).join('')}</div>` : '';
  return orEmpty(shown, `${stack}<ul class="shares">${shown.map(([name, seconds]) => `<li>${colours ? `<u style="--c:${colours[name]}"></u>` : ''}${names[name]}<b>${percent(seconds / all)}</b></li>`).join('')}</ul>`);
}

const ways = ({ hows, devices }) => card('quarter', 'How they play', 'Share of the time.', `${shares(hows, HOWS, HOW_COLOURS)}<h2 class="next">On what</h2>${shares(devices, DEVICES)}`);

function comingBack({ cohorts }) {
  const weeks = Math.max(1, ...cohorts.map(({ back }) => back.length - 1));
  const heads = Array.from({ length: weeks }, (_, k) => `<th scope="col">Week ${k + 1}</th>`).join('');
  const cell = (count, people, going) => `<td class="${going ? 'going' : ''}" style="--share:${count / people}"><i></i><span>${percent(count / people)}</span></td>`;
  const rows = cohorts.map(({ week, people, back }) => `<tr><th scope="row">${shortDate(week)}</th><td>${people}</td>${back.slice(1).map((count, k) => cell(count, people, k === back.length - 2)).join('')}</tr>`);
  return card('five', 'Do they come back?', 'Of the devices that first played in a week, how many played again later. This week is still going, so it has no colour.', orEmpty(rows, `<div class="scroll"><table><tr><th scope="col">First played</th><th scope="col">Devices</th>${heads}</tr>${rows.join('')}</table></div>`));
}

const MARKS = { hard: ['odd', '! too hard'], easy: ['odd', '! too easy'], fair: ['fine', '✓ fair'], few: ['', 'few games'] };

function rivals({ rivals: list }) {
  const rows = list.slice(0, 8).map(({ id, level, games, won, fair, verdict }) => row({
    columns: 'minmax(0,1.3fr) minmax(0,1fr) 3em 6.2em', name: `${titleOf(id)}${level ? `, ${LEVELS[level]}` : ''}`, share: won, value: percent(won), odd: MARKS[verdict][0] === 'odd',
    extra: `<span class="mark ${MARKS[verdict][0]}">${MARKS[verdict][1]}</span>`,
    tip: tipOf(GAMES[id].title, `won ${Math.round(won * games)} of ${plural(games, 'game', 'games')}`, `an even game would be ${percent(fair)}`)
  }));
  return card('third', 'Do they beat the computer?', 'One person against CPU players.', orEmpty(rows, `<ul class="bars">${rows.join('')}</ul>`));
}

function wherefrom({ places }) {
  const rows = places.map(([place, seconds]) => row({ columns: 'minmax(0,1fr) minmax(0,1fr) 4.4em', name: esc(place), share: seconds / places[0][1], value: nice(seconds), tip: tipOf(place, `${nice(seconds)} played`) }));
  return card('quarter', 'Where from', 'City or country, by time.', orEmpty(rows, `<ul class="bars">${rows.join('')}</ul>`));
}

const NOTES = {
  hard: ({ id, level, won, games }) => `<b>${titleOf(id)}${level ? ` on ${LEVELS[level]}` : ''} looks too hard.</b> People won ${percent(won)} of ${games} games.`,
  easy: ({ id, level, won, games }) => `<b>${titleOf(id)}${level ? ` on ${LEVELS[level]}` : ''} looks too easy.</b> People won ${percent(won)} of ${games} games.`,
  unfinished: ({ id, starts, ends, takes }) => `<b>${titleOf(id)} is rarely finished.</b> ${ends} of ${starts} games got to the end${takes ? `, and a full game takes ${nice(takes)}` : ''}.`,
  loyal: ({ id, share, usual }) => `<b>${titleOf(id)} brings people back.</b> ${percent(share)} of its players played again the week after. For all games it is ${percent(usual)}.`
};

function notes({ notes: list }) {
  const inside = list.length ? `<ul class="notes">${list.map(note => `<li>${label(note.id, 34)}<span>${NOTES[note.kind](note)}</span></li>`).join('')}</ul>` : '<p class="empty">Nothing stands out. A game needs 10 plays before it is judged.</p>';
  return card('all', 'Worth a look', 'The page points these out by itself.', inside);
}

function renderNumbers(numbers) {
  const { hours, usual, days, time, first, kept } = numbers;
  const dashed = usual ? ` The dashed line is a usual ${weekday(time.day)}.` : '';
  $('since').textContent = first ? `Counting since ${longDate(first)}` : 'Counting starts with the first game';
  $('warning').hidden = kept !== false;
  $('warning').textContent = 'These numbers are only in memory: they are lost when the store restarts. DEPLOY.md says how to keep them.';
  $('numbers').innerHTML = [
    tilesHtml(numbers),
    card('half', 'When people play', `Time played in each hour${range > 1 ? ', on a normal day' : ' today'}.${dashed}`, hoursPlot(hours, usual)),
    card('half', 'Time spent, day by day', 'All play added up, over the last 30 days.', daysPlot(days, shortDate)),
    mostPlayed(numbers),
    finished(numbers),
    ways(numbers),
    comingBack(numbers),
    rivals(numbers),
    wherefrom(numbers),
    notes(numbers)
  ].join('');
}

/* ---------- fetching ---------- */

async function fetchJson(path) {
  const response = await fetch(`${route}${path}`, { cache: 'no-store' });
  if (response.status === 401) location.reload();
  if (!response.ok) throw new Error(`${path}: ${response.status}`);
  return response.json();
}

function complain(error) {
  console.error(error);
  $('warning').hidden = false;
  $('warning').textContent = 'No answer from the server. Trying again by itself.';
}

const showLive = () => fetchJson('/live').then(renderLive).catch(complain);

async function showNumbers() {
  const asked = range;
  const numbers = await fetchJson(`/numbers?days=${asked}`).catch(complain);
  if (numbers && asked === range) renderNumbers(numbers);
  $('numbers').classList.remove('waiting');
}

function every(ms, work) {
  setInterval(() => document.visibilityState === 'visible' && work(), ms);
  work();
}

document.querySelector('.ranges').addEventListener('click', event => {
  const button = event.target.closest('[data-days]');
  if (!button) return;
  range = Number(button.dataset.days);
  document.querySelectorAll('[data-days]').forEach(other => other.setAttribute('aria-pressed', String(other === button)));
  $('numbers').classList.add('waiting');
  showNumbers();
});

/* ---------- a closer look ---------- */

function showTip(event) {
  const spot = event.target.closest('[data-tip]');
  $('tip').hidden = !spot;
  if (!spot) return;
  const [title, ...lines] = spot.dataset.tip.split('|');
  $('tip').innerHTML = `<b>${esc(title)}</b>${lines.map(esc).join('<br>')}`;
  const { offsetWidth, offsetHeight } = $('tip');
  $('tip').style.left = `${Math.max(8, Math.min(innerWidth - offsetWidth - 8, event.clientX + 14))}px`;
  $('tip').style.top = `${Math.min(innerHeight - offsetHeight - 8, event.clientY + 14)}px`;
}

addEventListener('pointermove', showTip);
addEventListener('pointerdown', showTip);
addEventListener('scroll', () => { $('tip').hidden = true; }, { passive: true });

try {
  const { theme, font } = JSON.parse(localStorage.getItem('khelo-look')) || {};
  if (theme) document.documentElement.dataset.theme = theme;
  if (font) document.documentElement.dataset.font = font;
} catch (error) {
  document.documentElement.dataset.theme = 'matchbox';
}

every(LIVE_MS, showLive);
every(NUMBERS_MS, showNumbers);

/* A number on the way to People: who can't get in. */
every(NUMBERS_MS, async () => {
  const { people = [] } = await fetchJson('/people/asking').catch(() => ({}));
  $('asking').hidden = !people.length;
  $('asking').textContent = people.length;
});
