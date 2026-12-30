import { pictureHtml } from '/games/zindagi/pictures.js';
import { esc } from './charts.js';

/* The people with an account: who can't get in, and what the owner can do for them. */

const { route } = document.body.dataset;
const box = document.getElementById('people');
const FEW = 12;
const DAY = 24 * 60 * 60 * 1000;

let people = [];
let codes = {};
let wanted = '';
let all = false;
let opened = 0;
let problem = '';

const since = at => {
  const days = Math.floor((Date.now() - new Date(at)) / DAY);
  return days < 1 ? 'today' : days === 1 ? 'yesterday' : `${days} days ago`;
};

const button = (what, id, text, extra = '') => `<button type="button" data-do="${what}" data-id="${id}" class="${extra}">${text}</button>`;

function helpHtml({ id, name, asked, coded }) {
  const code = codes[id];
  const next = code
    ? `<p>Give <b>${esc(name)}</b> this code. It works once, for a day.</p><output>${code}</output>`
    : `<p><b>${esc(name)}</b> asked ${since(asked)}.${coded ? ' They have a code.' : ''} Make sure it is really them, then make a code.</p>`;
  return `<li>${next}<div>${button('code', id, code || coded ? 'Another code' : 'Make a code', 'main')}${button('dismiss', id, 'Done')}</div></li>`;
}

const toolsHtml = ({ id, blocked }) => `<div>
    ${codes[id] ? `<output>${codes[id]}</output>` : button('code', id, 'New password code')}
    ${button('rename', id, 'Change the name')}${button(blocked ? 'allow' : 'block', id, blocked ? 'Let back in' : 'Block')}${button('remove', id, 'Delete', 'danger')}
  </div>`;

const personHtml = ({ id, name, face, blocked, joined, seen }) => `<li>
  <span class="face">${pictureHtml(face)}</span>
  <span><b>${esc(name)}</b><small>${blocked ? 'Blocked. ' : ''}Here ${since(seen)}, joined ${since(joined)}</small></span>
  <button type="button" data-do="more" data-id="${id}" aria-expanded="${id === opened}" aria-label="What to do with ${esc(name)}">More</button>
  ${id === opened ? toolsHtml({ id, blocked }) : ''}</li>`;

function render() {
  const asking = people.filter(({ asked }) => asked);
  const found = people.filter(({ name }) => name.toLowerCase().includes(wanted.toLowerCase()));
  const shown = all || wanted ? found : found.slice(0, FEW);
  const focus = document.activeElement === box.querySelector('input');
  box.innerHTML = `<h2>People with an account</h2>
    <p class="count">${people.length || 'Nobody yet'}</p>
    ${problem ? `<p class="problem" role="alert">${esc(problem)}</p>` : ''}
    ${asking.length ? `<h3>Can\u2019t get in</h3><ul class="asking">${asking.map(helpHtml).join('')}</ul>` : ''}
    ${people.length ? `<input type="search" placeholder="Find a name" aria-label="Find a name" value="${esc(wanted)}"><ul class="folk">${shown.map(personHtml).join('')}</ul>` : ''}
    ${shown.length < found.length ? '<button type="button" data-do="all">Show everybody</button>' : ''}`;
  if (!focus) return;
  const input = box.querySelector('input');
  input.focus();
  input.setSelectionRange(wanted.length, wanted.length);
}

async function fetchPeople(said = null) {
  const how = said ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(said) } : {};
  const response = await fetch(`${route}/people`, { cache: 'no-store', ...how });
  if (response.status === 401) location.reload();
  if (!response.ok) throw new Error('The database gives no answer. Accounts wait until it is back.');
  return response.json();
}

function take(answer) {
  problem = answer.problem || '';
  if (!answer.people) return;
  box.hidden = !answer.on;
  people = answer.people;
}

const nameOf = id => people.find(person => person.id === id).name;

const WORK = {
  code: async id => {
    const { code } = await fetchPeople({ id, make: 'code' });
    codes[id] = code;
    return fetchPeople();
  },
  dismiss: id => {
    delete codes[id];
    return fetchPeople({ id, dismiss: true });
  },
  rename: id => {
    const name = prompt('The new name', nameOf(id));
    return name ? fetchPeople({ id, rename: name }) : {};
  },
  block: id => (confirm(`Block ${nameOf(id)}? They are logged out everywhere and can\u2019t get back in.`) ? fetchPeople({ id, block: true }) : {}),
  allow: id => fetchPeople({ id, block: false }),
  remove: id => (confirm(`Delete ${nameOf(id)} with all their scores and games? This can\u2019t be undone.`) ? fetchPeople({ id, remove: true }) : {}),
  more: id => {
    opened = opened === id ? 0 : id;
    return {};
  },
  all: () => {
    all = true;
    return {};
  }
};

async function run(work) {
  try {
    take(await work());
  } catch (error) {
    problem = error.message;
    box.hidden = false;
  }
  render();
}

box.addEventListener('click', event => {
  const { do: what, id } = event.target.closest('button')?.dataset || {};
  if (what) run(() => WORK[what](Number(id)));
});
box.addEventListener('input', event => {
  wanted = event.target.value;
  render();
});

/* Not while the owner is in the middle of something. */
export function showPeople() {
  if (opened || box.contains(document.activeElement)) return;
  run(() => fetchPeople());
}
