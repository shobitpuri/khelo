import { faceOf } from '/app/faces.js';
import { LABELS, labelArt } from '/app/labels.js';
import { PORTRAITS, colourOfPortrait, portraitArt } from '/app/portraits.js';
import { esc, nice } from './charts.js';

/* The people with an account: finding them, helping them back in, and looking after the list. */

const { route } = document.body.dataset;
const REFRESH_MS = 60000;
const TYPING_MS = 250;
const DAY = 24 * 60 * 60 * 1000;
const LOST = 'The database gives no answer. Accounts wait until it is back.';

const $ = id => document.getElementById(id);
const wanted = { find: '', show: 'all', sort: 'seen', page: 0 };
let turn = 0;
let open = null;

/* ---------- words ---------- */

const dayOf = at => Math.floor((new Date(at).getTime() - new Date().getTimezoneOffset() * 60000) / DAY);

function since(at) {
  const days = dayOf(Date.now()) - dayOf(at);
  if (days <= 0) return 'today';
  if (days === 1) return 'yesterday';
  return days < 60 ? `${days} days ago` : new Date(at).toLocaleDateString('en-GB', { month: 'short', year: 'numeric' });
}

const dateText = at => new Date(at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
const timeText = at => new Date(at).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
const plural = (count, one, many) => `${count} ${count === 1 ? one : many}`;
function faceHtml(face) {
  const name = faceOf(face);
  const drawn = PORTRAITS.includes(name);
  const colour = drawn ? colourOfPortrait(name) : LABELS[name].colour;
  return `<span class="face${drawn ? ' drawn' : ''}" style="--label:var(--label-${colour});--accent:var(--${colour === 'gold' ? 'accent-gold' : 'gold'})">${drawn ? portraitArt(name) : labelArt(name)}</span>`;
}
const button = (what, text, extra = '', more = '') => `<button type="button" class="${extra}" data-do="${what}" ${more}>${text}</button>`;

const DEEDS = {
  code: () => 'made a password code',
  create: () => 'made the account',
  rename: detail => `changed the name, it was ${esc(detail)}`,
  block: () => 'blocked',
  unblock: () => 'let back in',
  logout: () => 'logged out everywhere',
  logoutone: () => 'logged out one device',
  dismiss: () => 'took off the list of who can\u2019t get in',
  delete: () => 'deleted an account'
};

/* ---------- asking the server ---------- */

async function fetchJson(path, said = null) {
  const how = said ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(said) } : {};
  const response = await fetch(`${route}/people/${path}`, { cache: 'no-store', ...how }).catch(() => { throw new Error('No connection.'); });
  if (response.status === 401) location.reload();
  if (!response.ok) throw new Error(LOST);
  const answer = await response.json();
  if (answer.problem) throw new Error(answer.problem);
  return answer;
}

function warn(text = '') {
  $('warning').hidden = !text;
  $('warning').textContent = text;
}

/* ---------- the page ---------- */

const tag = person => (person.blocked ? '<i class="tag bad">Blocked</i>' : person.asked ? '<i class="tag">Can\u2019t get in</i>' : '');
const personHtml = person => `<li><button type="button" data-open="${person.id}">${faceHtml(person.face)}<span><b>${esc(person.name)}${tag(person)}</b><small>Here ${since(person.seen)}, joined ${since(person.joined)}</small></span><em>${plural(person.plays, 'game', 'games')}</em></button></li>`;
const askerHtml = person => `<li><button type="button" data-open="${person.id}">${faceHtml(person.face)}<span><b>${esc(person.name)}</b><small>Asked ${since(person.asked)}${person.coded ? ', has a code' : ''}</small></span><em class="go">Help</em></button></li>`;
const tile = (count, name) => `<li><b>${count}</b><span>${name}</span></li>`;

function renderList({ people, total, each, counts }) {
  const last = Math.max(0, Math.ceil(total / each) - 1);
  if (!people.length && wanted.page) {
    wanted.page = 0;
    showList();
    return;
  }
  const { people: all, fresh, here, away, blocked } = counts;
  $('tiles').innerHTML = [tile(all, all === 1 ? 'account' : 'accounts'), tile(fresh, 'new this week'), tile(here, 'here this week'), tile(away, 'away for 60 days'), tile(blocked, 'blocked')].join('');
  $('list').innerHTML = people.map(personHtml).join('') || `<li class="none">${all ? 'Nobody like that.' : 'Nobody has an account yet.'}</li>`;
  $('pages').innerHTML = total > each ? `${button('before', 'Back', '', wanted.page ? '' : 'disabled')}<span>${wanted.page * each + 1} to ${wanted.page * each + people.length} of ${total}</span>${button('after', 'Next', '', wanted.page < last ? '' : 'disabled')}` : '';
}

async function showList() {
  const mine = ++turn;
  const answer = await fetchJson(`list?${new URLSearchParams(wanted)}`);
  if (answer.off) {
    warn('This server has no database, so there are no accounts. DEPLOY.md says how to add one.');
    return;
  }
  if (mine !== turn) return;
  $('all').hidden = false;
  renderList(answer);
}

async function showAskers() {
  const { people = [] } = await fetchJson('asking');
  $('asking').hidden = !people.length;
  $('asking').textContent = people.length;
  $('askers').hidden = !people.length;
  $('askersList').innerHTML = people.map(askerHtml).join('');
}

const deedHtml = ({ at, what, detail, id, name }) => `<li><time>${timeText(at)}</time><span>${name ? `<button type="button" class="plain" data-open="${id}">${esc(name)}</button>: ` : ''}${(DEEDS[what] || (() => esc(what)))(detail)}</span></li>`;

async function showLog() {
  const { log = [] } = await fetchJson('log');
  $('log').innerHTML = log.map(deedHtml).join('') || '<li class="none">Nothing yet.</li>';
}

async function showAll() {
  try {
    await Promise.all([showList(), showAskers(), showLog()]);
    if ($('all').hidden === false) warn();
  } catch (error) {
    warn(error.message);
  }
}

/* ---------- one person ---------- */

const fact = (name, value) => `<div><dt>${name}</dt><dd>${value}</dd></div>`;
const SEES = { everyone: 'Everyone', friends: 'Friends', me: 'Nobody' };

function helpHtml({ asked, coded, until }) {
  const why = asked ? `Asked for help ${since(asked)}. Make sure it is really them.` : 'Forgot the password? Make a code and pass it on.';
  const now = coded ? ` There is a code already, until ${timeText(until)}. A new one replaces it.` : '';
  return `<section class="help"><p>${why}${now}</p><div>${button('code', 'Make a code', 'main')}${asked ? button('dismiss', 'Take off the list') : ''}</div></section>`;
}

const deviceHtml = ({ id, device, seen }) => `<li><span><b>${esc(device)}</b><small>Used ${since(seen)}</small></span>${button('logout', 'Log out', '', `data-device="${id}" aria-label="Log out ${esc(device)}"`)}</li>`;

function renderPerson({ person, devices, log }) {
  open = person;
  $('person').innerHTML = `
    <div class="who">${faceHtml(person.face)}<h2 id="personName">${esc(person.name)}${tag(person)}</h2>${button('close', '✕', 'close', 'aria-label="Close"')}</div>
    ${person.blocked ? '' : helpHtml(person)}
    <dl>${[fact('Joined', dateText(person.joined)), fact('Last here', since(person.seen)), fact('Games', person.plays), fact('Time', nice(person.seconds)), fact('Friends', person.friends), fact('Kept games', person.keeps), fact('Scores seen by', SEES[person.sees])].join('')}</dl>
    <section><h3>Devices</h3>${devices.length ? `<ul class="devices">${devices.map(deviceHtml).join('')}</ul>${devices.length > 1 ? button('logout', 'Log out everywhere') : ''}` : '<p>Not logged in anywhere.</p>'}</section>
    ${log.length ? `<section><h3>What you did</h3><ol class="log">${log.map(deedHtml).join('')}</ol></section>` : ''}
    <div class="deeds">${button('rename', 'Rename')}${person.blocked ? button('unblock', 'Let back in') : button('block', 'Block')}${button('delete', 'Delete', 'danger')}</div>`;
}

async function openPerson(id) {
  try {
    renderPerson(await fetchJson(`one?id=${id}`));
    if (!$('person').open) $('person').showModal();
  } catch (error) {
    $('person').close();
    warn(error.message);
    showList().catch(() => {});
  }
}

/* ---------- a question, or a code ---------- */

let answered = () => {};

/* Asks once, with the name of what is about to happen on the button. */
function askFirst({ title, text = '', field = null, yes, danger = false, work }) {
  const input = field ? `<label>${field.label}<input name="name" value="${esc(field.value || '')}" maxlength="16" autocomplete="off" spellcheck="false" required></label>` : '';
  $('ask').innerHTML = `<form><h2 id="askTitle">${title}</h2>${text ? `<p>${text}</p>` : ''}${input}<p class="problem" role="alert" hidden></p><div class="deeds"><button class="${danger ? 'danger full' : 'main'}">${yes}</button>${button('no', 'Cancel')}</div></form>`;
  answered = work;
  if (!$('ask').open) $('ask').showModal();
  const box = $('ask').querySelector('input');
  if (box) box.select();
}

function showCode({ name, code }) {
  const message = `Set a new password for Khelo here: ${location.origin}/#me/forgot\nName: ${name}\nCode: ${code}\nThe code works once, for a day.`;
  $('ask').innerHTML = `<h2 id="askTitle">A code for ${esc(name)}</h2><output>${code}</output><p>It works once, for a day, and isn\u2019t shown again. They open Khelo, tap Log in, then \u201cForgot the password?\u201d.</p><div class="deeds">${button('copy', 'Copy a message', 'main')}${button('no', 'Done')}</div>`;
  $('ask').dataset.message = message;
  if (!$('ask').open) $('ask').showModal();
}

async function copyMessage(element) {
  try {
    await navigator.clipboard.writeText($('ask').dataset.message);
    element.textContent = 'Copied';
  } catch (error) {
    getSelection().selectAllChildren($('ask').querySelector('output'));
  }
}

const tell = (what, more = {}) => fetchJson('do', { what, id: open && open.id, ...more });

const WORK = {
  close: () => $('person').close(),
  no: () => $('ask').close(),
  copy: copyMessage,
  before: () => {
    wanted.page -= 1;
    return showList();
  },
  after: () => {
    wanted.page += 1;
    return showList();
  },
  code: async () => showCode(await tell('code')),
  dismiss: () => tell('dismiss'),
  unblock: () => tell('unblock'),
  logout: ({ dataset }) => tell('logout', { device: Number(dataset.device) || 0 }),
  rename: () => askFirst({ title: 'Change the name', text: 'They log in with the new name from now on. Tell them.', field: { label: 'New name', value: open.name }, yes: 'Change it', work: ({ name }) => tell('rename', { name }) }),
  block: () => askFirst({ title: `Block ${esc(open.name)}?`, text: 'They are logged out everywhere and can\u2019t get back in. Their scores and games stay.', yes: 'Block', danger: true, work: () => tell('block') }),
  delete: () => askFirst({ title: `Delete ${esc(open.name)}?`, text: 'All their scores, friends and games go for good. This can\u2019t be undone. Type the name to go on.', field: { label: 'Name' }, yes: 'Delete for good', danger: true, work: async ({ name }) => {
    await tell('delete', { name });
    $('person').close();
  } })
};

const CHANGES = ['code', 'dismiss', 'unblock', 'logout'];

function addAccount() {
  open = null;
  askFirst({ title: 'New account', text: 'For somebody who needs a hand. They choose the password themselves, with a code from you.', field: { label: 'Name' }, yes: 'Make it', work: async ({ name }) => {
    const made = await fetchJson('do', { what: 'create', name });
    showCode(made);
    return 'stay';
  } });
}

async function refresh() {
  await showAll();
  if (open && $('person').open) await openPerson(open.id);
}

document.addEventListener('click', async event => {
  const element = event.target.closest('button');
  if (!element) return;
  if (element.dataset.open) openPerson(Number(element.dataset.open));
  const { do: what } = element.dataset;
  if (!what) return;
  try {
    await WORK[what](element);
    if (CHANGES.includes(what)) await refresh();
  } catch (error) {
    $('person').close();
    warn(error.message);
  }
});

$('ask').addEventListener('submit', async event => {
  event.preventDefault();
  const form = event.target;
  const submit = form.querySelector('.deeds button');
  submit.disabled = true;
  try {
    const next = await answered(Object.fromEntries(new FormData(form)));
    if (next !== 'stay') $('ask').close();
    await refresh();
  } catch (error) {
    form.querySelector('.problem').textContent = error.message;
    form.querySelector('.problem').hidden = false;
  }
  submit.disabled = false;
});

/* A tap beside a window closes it. A code stays until you say so. */
for (const id of ['person', 'ask']) {
  $(id).addEventListener('click', event => {
    if (event.target === $(id) && !$(id).querySelector('output')) $(id).close();
  });
}
$('add').addEventListener('click', addAccount);

let typing = 0;
$('find').addEventListener('input', event => {
  clearTimeout(typing);
  typing = setTimeout(() => {
    Object.assign(wanted, { find: event.target.value, page: 0 });
    showList().catch(error => warn(error.message));
  }, TYPING_MS);
});
for (const id of ['show', 'sort']) {
  $(id).addEventListener('change', event => {
    Object.assign(wanted, { [id]: event.target.value, page: 0 });
    showList().catch(error => warn(error.message));
  });
}

try {
  const { theme, font } = JSON.parse(localStorage.getItem('khelo-look')) || {};
  if (theme) document.documentElement.dataset.theme = theme;
  if (font) document.documentElement.dataset.font = font;
} catch (error) {
  document.documentElement.dataset.theme = 'matchbox';
}

setInterval(() => document.visibilityState === 'visible' && !document.querySelector('dialog[open]') && showAll(), REFRESH_MS);
showAll();
