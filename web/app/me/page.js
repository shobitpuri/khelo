import { esc } from '../../games/shared/util.js';
import { accountsOn, checkAccount, me } from '../account.js';
import { bySteps } from '../arrows.js';
import { code, forgot, join, logIn, newCode, welcome } from './door.js';
import { boards } from './boards.js';
import { friends } from './friends.js';
import { account } from './mine.js';
import { now } from './now.js';
import { faceHtml } from './parts.js';
import { games, scores } from './scores.js';

/*
 * The pages behind the face on Home. Each part gives its title and its html, and what its forms and buttons do.
 * What they do answers with the part to open next, null to draw this one again, or nothing.
 */

const DOOR = { '': welcome, join, in: logIn, forgot };
const INSIDE = { '': scores, now, boards, friends, account };
const DEEPER = { games };
const SLOW_MS = 250;

const page = document.getElementById('me');
const body = page.querySelector('.mebody');
let open = null;
let where = '';
let asked = 0;

function partFor(address) {
  if (newCode()) return code;
  const parts = me() ? { ...INSIDE, ...DEEPER } : DOOR;
  return parts[address] || parts[''];
}

function frame(part) {
  page.querySelector('h1').textContent = part.title;
  document.title = part.title;
  const tabs = me() && part !== code;
  page.querySelector('.metabs').hidden = !tabs;
  page.querySelector('.metabs').innerHTML = tabs ? Object.entries(INSIDE).map(([address, { tab }]) => `<a href="#me${address && `/${address}`}"${INSIDE[address] === part ? ' aria-current="page"' : ''}>${tab}</a>`).join('') : '';
}

async function draw() {
  const part = partFor(where);
  const turn = ++asked;
  const slow = setTimeout(() => body.classList.add('waiting'), SLOW_MS);
  let html = '';
  try {
    html = part.html(part.load ? await part.load(where) : null);
  } catch (error) {
    if (turn !== asked) return;
    if (part !== partFor(where)) return draw();
    html = `<section class="mepanel"><p role="alert">${esc(error.message)}</p><button type="button" class="m-go quiet" data-do="again">Try again</button></section>`;
  } finally {
    clearTimeout(slow);
  }
  if (turn !== asked) return;
  if (open && open !== part && open.left) open.left();
  const same = open === part;
  open = part;
  frame(part);
  body.innerHTML = html;
  body.classList.remove('waiting');
  showWorn();
  if (!same) page.scrollTop = 0;
}

/* The pictures scroll in a box of their own: it opens at mine. */
function showWorn() {
  const worn = body.querySelector('.mefaces :checked');
  if (worn) worn.closest('.mefaces').scrollTop = worn.parentElement.offsetTop - 70;
}

function go(next) {
  if (next === undefined) return undefined;
  if (next === null) return draw();
  const address = `#me${next && `/${next}`}`;
  if (location.hash === address) return draw();
  location.hash = address;
  return undefined;
}

/* Who is online changed: the page that shows it changes too. */
export function refreshNow() {
  if (!page.hidden && open === now && !body.querySelector(':focus-visible')) draw();
}

export async function showMe(address) {
  where = address.split('/').slice(1).join('/');
  if (!accountsOn()) await checkAccount();
  if (!accountsOn()) {
    location.hash = '';
    return;
  }
  draw();
}

/* ---------- what is tapped and sent ---------- */

function complain(form, text) {
  const problem = form.querySelector('.meproblem');
  problem.textContent = text;
  problem.hidden = false;
  problem.scrollIntoView({ block: 'nearest' });
}

async function send(event) {
  const form = event.target.closest('[data-form]');
  if (!form) return;
  event.preventDefault();
  const button = form.querySelector('[type=submit]');
  if (button.disabled) return;
  button.disabled = true;
  try {
    await go(await open.forms[form.dataset.form](Object.fromEntries(new FormData(form))));
  } catch (error) {
    complain(form, error.message);
  } finally {
    button.disabled = false;
  }
}

/* A choice from a list. A picture shows at once, also before it is saved. */
async function pick({ target }) {
  const worn = page.querySelector('.mewho .meface');
  if (target.name === 'face' && worn) worn.outerHTML = faceHtml(target.value);
  if (!target.matches('select')) return;
  await go(open.choices[target.name](target.value));
}

function peek(button) {
  const input = button.previousElementSibling;
  const shown = input.type === 'text';
  input.type = shown ? 'password' : 'text';
  button.textContent = shown ? 'Show' : 'Hide';
  button.setAttribute('aria-pressed', String(!shown));
}

async function tap(event) {
  const button = event.target.closest('[data-do]');
  if (!button || button.disabled) return;
  const { do: what } = button.dataset;
  if (what === 'peek') return peek(button);
  if (what === 'again') return draw();
  button.disabled = true;
  try {
    await go(await open.actions[what](button));
  } catch (error) {
    page.querySelector('.menote').textContent = error.message;
    page.querySelector('.menote').hidden = false;
  } finally {
    button.disabled = false;
  }
  return undefined;
}

function byKeys(event) {
  if (page.hidden) return;
  if (event.key === 'Escape') document.getElementById('meBack').click();
  const writing = event.target.matches('input:not([type=radio])') && /^Arrow(Left|Right)$/.test(event.key);
  if (!writing && event.target.type !== 'radio') bySteps(event, page);
}

page.addEventListener('submit', send);
page.addEventListener('change', pick);
page.addEventListener('click', tap);
page.addEventListener('click', () => { page.querySelector('.menote').hidden = true; }, true);
document.addEventListener('keydown', byKeys);
