import { lessonFor, loadGame } from '../app/loader.js';
import { LABELS } from '../app/labels.js';
import { GAMES } from '../app/registry.js';
import { watchInputs } from '../games/shared/widgets.js';
import { $o, esc } from './core.js';
import { hasCpus } from '../engine/speeds.js';
import { act, command, phone, savePhone, speedHtml, stopPhoneLink } from './phone.js';
import { leave } from './routing.js';

/* ---------- phone sheets ---------- */

export function sheet(html, bind) {
  const el = $o('phoneSheet');
  el.innerHTML = `<div class="phcard" role="dialog" aria-modal="true">${html}</div>`;
  el.hidden = false;
  el.onclick = e => {
    if (e.target === el && !lesson) closeSheet();
  };
  bind(el);
}

let lesson = null;

/* The lesson behind the ?, while you wait or play with a remote. */
export async function openLesson(id) {
  await loadGame(id);
  closeSheet();
  sheet(`<div class="phhead"><h2>${esc(GAMES[id].title)}</h2><button class="phclose" type="button" aria-label="Close">\u2715</button></div>`, el => {
    const card = el.querySelector('.phcard');
    lesson = lessonFor(id, { colour: LABELS[id].colour, quiet: !phone.state.table, onDone: closeSheet });
    card.classList.add('phlesson');
    card.append(lesson.el);
    el.querySelector('.phclose').addEventListener('click', closeSheet);
    lesson.start();
  });
}

export function closeSheet() {
  if (lesson) lesson.stop();
  lesson = null;
  $o('phoneSheet').hidden = true;
  $o('phoneSheet').innerHTML = '';
  phone.trade = null;
}

export function confirmSheet(text, label, run) {
  sheet(`<h2>${esc(text)}</h2><div class="phbtns"><button class="phbtn warn" type="button" data-y>${esc(label)}</button><button class="phbtn alt" type="button" data-n>Cancel</button></div>`, el => {
    el.querySelector('[data-y]').addEventListener('click', () => {
      closeSheet();
      run();
    });
    el.querySelector('[data-n]').addEventListener('click', closeSheet);
  });
}

export function confirmLeave() {
  confirmSheet('Leave this room?', 'Leave', () => {
    stopPhoneLink();
    phone.code = '';
    savePhone();
    leave();
  });
}

export function openHostSheet() {
  const s = phone.state;
  if (!s) return;
  const seats = (s.seats || []).filter(seat => !seat.online || seat.cpuFor);
  const seatRows = seats.map(seat => seat.cpuFor
    ? `<div class="phitem" style="--c:var(--p-purple)"><b>${esc(seat.name)}</b><small>The CPU is playing for them</small></div>`
    : `<div class="phitem" style="--c:var(--p-red)"><b>${esc(seat.name)}</b><small>Offline</small><div class="phbtns"><button class="phbtn" type="button" data-cpu="${esc(seat.id)}">Let the CPU play for them</button></div></div>`).join('');
  const inGame = s.phase === 'game';
  const speeds = inGame && !s.table && hasCpus(s.game.view) ? speedHtml(s) : '';
  sheet(`<h2>Host controls</h2><p>Room ${esc(s.code)}</p>
    ${seatRows ? `<div class="phlist">${seatRows}</div>` : ''}
    ${speeds}
    <div class="phbtns" style="margin-top:12px">
      ${s.mayKeep ? '<button class="phbtn" type="button" data-c="later">Go on another day</button>' : ''}
      ${inGame ? '<button class="phbtn" type="button" data-c="again">Restart this game</button><button class="phbtn alt" type="button" data-c="lobby">Back to the lobby</button>' : ''}
      ${s.table ? '' : `<button class="phbtn alt" type="button" data-c="mute">${s.muted ? 'Unmute' : 'Mute'} the big screen</button>`}
      <button class="phbtn alt" type="button" data-c="close">Close</button></div>`, el => {
    el.querySelectorAll('[data-cpu]').forEach(b => b.addEventListener('click', () => {
      closeSheet();
      command('cpuFor', { id: b.dataset.cpu });
    }));
    el.querySelectorAll('[data-speed]').forEach(b => b.addEventListener('click', () => {
      command('speed', { speed: b.dataset.speed });
      el.querySelectorAll('[data-speed]').forEach(other => other.setAttribute('aria-pressed', String(other === b)));
    }));
    el.querySelectorAll('[data-c]').forEach(b => b.addEventListener('click', () => {
      const cmd = b.dataset.c;
      if (cmd === 'close') return closeSheet();
      if (cmd === 'mute' || cmd === 'later') {
        closeSheet();
        return command(cmd);
      }
      if (s.over) {
        closeSheet();
        return command(cmd);
      }
      const text = cmd === 'again' ? 'Restart the game? Everyone starts over.' : 'End the game and go back to the lobby?';
      confirmSheet(text, cmd === 'again' ? 'Restart' : 'End game', () => command(cmd));
    }));
  });
}

export function openTrade(data) {
  const partner = data.others[0];
  phone.trade = { data, with: partner.pi, give: new Set(), get: new Set(), giveCash: 0, getCash: 0 };
  renderTrade();
}

export function renderTrade() {
  const t = phone.trade;
  const them = t.data.others.find(o => o.pi === t.with);
  const chips = (owner, chosen, side) => owner.props.length
    ? `<div class="chips">${owner.props.map(p => `<button type="button" style="--c:${p.color}" aria-pressed="${chosen.has(p.i)}" data-${side}="${p.i}">${esc(p.name)}</button>`).join('')}</div>`
    : '<div class="chips"><span class="none">No cities to trade</span></div>';
  sheet(`<h2>Propose a trade</h2>
    <div class="phrow"><b>Trade with</b></div>
    <div class="chips">${t.data.others.map(o => `<button type="button" style="--c:${o.color}" aria-pressed="${o.pi === t.with}" data-with="${o.pi}">${esc(o.name)}</button>`).join('')}</div>
    <div class="phrow"><b>You give</b></div>${chips(t.data.me, t.give, 'give')}
    <label class="phfield"><span>Cash you give (you have ₹${t.data.me.cash.toLocaleString('en-IN')})</span><input id="tGiveCash" type="number" inputmode="numeric" min="0" step="100" value="${t.giveCash}"></label>
    <div class="phrow"><b>${esc(them.name)} gives</b></div>${chips(them, t.get, 'get')}
    <label class="phfield"><span>Cash they give (they have ₹${them.cash.toLocaleString('en-IN')})</span><input id="tGetCash" type="number" inputmode="numeric" min="0" step="100" value="${t.getCash}"></label>
    <div class="phbtns"><button class="phbtn" type="button" data-send>Send offer to ${esc(them.name)}</button><button class="phbtn alt" type="button" data-cancel>Cancel</button></div>`, el => {
    const keepCash = () => {
      t.giveCash = Math.max(0, Math.round(Number($o('tGiveCash').value) || 0));
      t.getCash = Math.max(0, Math.round(Number($o('tGetCash').value) || 0));
    };
    el.querySelectorAll('[data-with]').forEach(b => b.addEventListener('click', () => {
      keepCash();
      t.with = +b.dataset.with;
      t.get = new Set();
      renderTrade();
    }));
    el.querySelectorAll('[data-give],[data-get]').forEach(b => b.addEventListener('click', () => {
      keepCash();
      const set = b.dataset.give !== undefined ? t.give : t.get;
      const i = +(b.dataset.give !== undefined ? b.dataset.give : b.dataset.get);
      if (set.has(i)) set.delete(i);
      else set.add(i);
      renderTrade();
    }));
    el.querySelector('[data-send]').addEventListener('click', () => {
      keepCash();
      act({ a: 'trade', with: t.with, give: [...t.give], get: [...t.get], giveCash: t.giveCash, getCash: t.getCash });
      closeSheet();
    });
    el.querySelector('[data-cancel]').addEventListener('click', closeSheet);
  });
}

watchInputs($o('phoneMain'), action => act(action));
$o('phoneMain').addEventListener('click', e => {
  const target = e.target.closest('[data-h]');
  if (!target || target.disabled) return;
  const run = phone.handlers[+target.dataset.h];
  if (run) run(target);
});
