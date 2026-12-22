  /* ---------- phone ---------- */

  const phone = {
    link: null,
    id: '',
    name: '',
    code: '',
    state: null,
    handlers: [],
    error: '',
    tvGone: false,
    connected: false,
    lastTurn: false,
    lastNote: 0,
    sel: -1,
    cardKey: '',
    pickOne: null,
    pickMany: new Set(),
    selKey: '',
    words: null,
    trade: null
  };

  function randomId() {
    const bytes = new Uint8Array(12);
    crypto.getRandomValues(bytes);
    return Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
  }

  function savePhone() {
    writeJson(PHONE_KEY, { id: phone.id, name: phone.name, code: phone.code });
  }

  function up(data) {
    if (phone.link) phone.link.send({ t: 'up', data });
  }

  const act = action => up({ t: 'act', act: action });
  const command = (cmd, extra) => up({ t: 'host', cmd, ...extra });

  function handler(run) {
    phone.handlers.push(run);
    return `data-h="${phone.handlers.length - 1}"`;
  }

  function toast(text) {
    const el = $o('phoneToast');
    el.textContent = text;
    el.hidden = false;
    clearTimeout(toast.timer);
    toast.timer = setTimeout(() => { el.hidden = true; }, 2600);
  }

  function flash(event) {
    const el = $o('phoneFlash');
    el.style.setProperty('--c', event.color || '#8b45c7');
    el.querySelector('b').textContent = event.big;
    el.querySelector('span').textContent = event.text || '';
    el.hidden = false;
    clearTimeout(flash.timer);
    flash.timer = setTimeout(() => { el.hidden = true; }, 1800);
    if ((event.ids || []).includes(phone.id) && navigator.vibrate) navigator.vibrate([90, 50, 90, 50, 160]);
  }

  function phoneMessage(m) {
    if (m.t === 'joined') {
      phone.connected = true;
      phone.tvGone = !m.screen;
      phone.error = '';
      renderPhone();
    }
    if (m.t === 'data' && m.data && m.data.t === 'state') {
      const view = m.data.s.view;
      const turn = !!(view && (view.turn || (view.ask && !view.ask.quiet)));
      if (turn && !phone.lastTurn && navigator.vibrate) navigator.vibrate([120, 60, 120]);
      phone.lastTurn = turn;
      const note = view && view.note ? view.note.n : 0;
      if (phone.state && note && note !== phone.lastNote) toast(view.note.text);
      phone.lastNote = note || phone.lastNote;
      phone.state = m.data.s;
      phone.tvGone = false;
      renderPhone();
    }
    if (m.t === 'data' && m.data && m.data.t === 'event') flash(m.data);
    if (m.t === 'screen') {
      phone.tvGone = !m.online;
      renderPhone();
    }
    if (m.t === 'error') {
      const reasons = {
        'no-room': `There's no room with the code ${phone.code}. Check the code on the TV.`,
        'room-full': 'That room is full.',
        removed: 'The host removed you from the room.'
      };
      phone.error = reasons[m.reason] || 'Couldn\u2019t join that room.';
      stopPhoneLink();
      phone.code = '';
      savePhone();
      renderJoin();
    }
    if (m.t === 'closed') {
      phone.connected = false;
      if (m.code === 4001) {
        phone.error = 'You opened this game in another tab, so this one stopped.';
        stopPhoneLink();
        renderJoin();
        return;
      }
      renderPhone();
    }
  }

  function stopPhoneLink() {
    if (phone.link) phone.link.stop();
    phone.link = null;
    phone.state = null;
    phone.connected = false;
  }

  function joinRoom(code, name) {
    phone.code = code.toUpperCase();
    phone.name = name;
    phone.error = '';
    savePhone();
    stopPhoneLink();
    phone.link = createLink(() => ({ t: 'join', code: phone.code, id: phone.id, name: phone.name }), phoneMessage);
    renderPhone();
  }

  function startPhone(code) {
    show('phone');
    const saved = readJson(PHONE_KEY) || {};
    phone.id = saved.id || randomId();
    phone.name = saved.name || '';
    const target = (code || saved.code || '').toUpperCase();
    savePhone();
    if (target && phone.name) joinRoom(target, phone.name);
    else renderJoin(target);
  }

  function renderJoin(code) {
    $o('phoneSheet').hidden = true;
    $o('phoneMain').innerHTML = `<div class="phtop"><button class="phicon" type="button" id="phBack">‹ Games</button></div>
      <form class="phcard" id="phJoin">
        <h1>Join the game</h1>
        <p>Type the code shown on the TV and the name everyone will see.</p>
        <label class="phfield"><span>Room code</span><input class="code" id="phCode" maxlength="4" autocomplete="off" autocapitalize="characters" spellcheck="false" value="${esc(code || phone.code || '')}" required></label>
        <label class="phfield"><span>Your name</span><input id="phName" maxlength="16" autocomplete="nickname" value="${esc(phone.name)}" required></label>
        <button class="phbtn" type="submit">Join</button>
        ${phone.error ? `<p class="pherr" role="alert">${esc(phone.error)}</p>` : ''}
      </form>`;
    $o('phBack').addEventListener('click', () => leave());
    $o('phJoin').addEventListener('submit', e => {
      e.preventDefault();
      const codeValue = $o('phCode').value.trim().toUpperCase();
      const name = $o('phName').value.trim();
      if (!/^[A-Z]{4}$/.test(codeValue)) {
        phone.error = 'The code is the four letters on the TV.';
        renderJoin(codeValue);
        return;
      }
      if (!name) return;
      joinRoom(codeValue, name);
    });
    const empty = !$o('phCode').value ? $o('phCode') : !$o('phName').value ? $o('phName') : null;
    if (empty) empty.focus();
  }

  function renderPhone() {
    if (mode !== 'phone' || !phone.code) return;
    phone.handlers = [];
    const s = phone.state;
    const parts = [];
    parts.push(`<div class="phtop"><span class="phroom">${esc(phone.code)}</span><span class="grow"></span>
      ${s && s.host ? `<button class="phicon" type="button" ${handler(openHostSheet)}>👑 Host</button>` : ''}
      <button class="phicon" type="button" ${handler(confirmLeave)}>Leave</button></div>`);
    if (!s) {
      parts.push(`<div class="phcard phwait"><h2>${phone.connected ? 'Joining…' : 'Connecting…'}</h2><p>Hold on a moment.</p></div>`);
    } else {
      if (phone.tvGone || !phone.connected) parts.push(`<div class="phask"><h2>${phone.connected ? 'The TV disconnected' : 'Reconnecting…'}</h2><p>${phone.connected ? 'Waiting for the TV to come back. Your seat is saved.' : 'Your seat is saved.'}</p></div>`);
      if (s.phase === 'lobby') parts.push(lobbyHtml(s));
      else if (!s.seated) parts.push(`<div class="phcard"><h2>You're watching</h2><p>${esc(s.status || '')}</p><p>You'll get a seat in the next game.</p></div>`);
      else parts.push(controllerHtml(s));
      parts.push(`<div class="phreacts">${REACTIONS.map((emoji, i) => `<button type="button" aria-label="React ${emoji}" ${handler(() => up({ t: 'react', i }))}>${emoji}</button>`).join('')}</div>`);
    }
    $o('phoneMain').innerHTML = parts.join('');
  }

  function lobbyHtml(s) {
    const who = `<ul class="phwho">${s.players.map(p => `<li class="${p.online ? '' : 'off'}">${esc(p.name)}${p.host ? ' 👑' : ''}</li>`).join('')}</ul>`;
    const title = GAMES[s.settings.game].title;
    if (!s.host) {
      return `<div class="phcard"><h1>You're in!</h1><p>${esc(s.hostName)} is the host and will pick the game.</p><h2>${esc(title)}</h2>${who}</div>`;
    }
    const games = Object.keys(RULES).map(id => {
      const rule = RULES[id];
      const range = rule.min === rule.max ? `${rule.min} players` : `${rule.min} to ${rule.max} players`;
      return `<button class="phgame" type="button" aria-pressed="${id === s.settings.game}" ${handler(() => command('game', { game: id }))}>${esc(GAMES[id].title)}<small>${range}</small></button>`;
    }).join('');
    const room = s.rule.max - s.humans;
    const levels = s.rule.levels ? `<div class="phrow"><b>CPU strength</b></div><div class="phseg">${LEVELS.map(([label, level]) => `<button type="button" aria-pressed="${s.settings.level === level}" ${handler(() => command('level', { level }))}>${label}</button>`).join('')}</div>` : '';
    return `<div class="phcard"><h1>You're the host</h1><p>Pick a game, add computer players if you need them, then start.</p>
      <div class="phgames">${games}</div>
      <div class="phrow"><b>CPU players</b><div class="phstep">
        <button type="button" aria-label="One less CPU player" ${s.settings.cpus <= 0 ? 'disabled' : ''} ${handler(() => command('cpus', { n: s.settings.cpus - 1 }))}>−</button>
        <output>${s.settings.cpus}</output>
        <button type="button" aria-label="One more CPU player" ${s.settings.cpus >= room ? 'disabled' : ''} ${handler(() => command('cpus', { n: s.settings.cpus + 1 }))}>+</button>
      </div></div>
      ${s.settings.cpus ? levels : ''}
      <h2>Players</h2>${who}
      ${s.problem ? `<p class="pherr">${esc(s.problem)}</p>` : ''}
      <div class="phbtns phsticky"><button class="phbtn go" type="button" ${s.problem ? 'disabled' : ''} ${handler(() => command('start'))}>Start ${esc(title)}</button></div></div>`;
  }

  function buttonHtml(b, extraClass) {
    const run = () => {
      if (b.confirm) confirmSheet(b.confirm, b.label, () => act(b.act));
      else act(b.act);
    };
    const classes = ['phbtn', b.alt ? 'alt' : '', b.warn ? 'warn' : '', extraClass || ''].join(' ');
    const disc = b.disc ? `<span class="phdisc" style="--d:${b.disc}"></span>` : '';
    return `<button class="${classes}" type="button" ${b.off ? 'disabled' : ''} ${handler(run)}>${disc}${esc(b.label)}${b.sub ? `<small>${esc(b.sub)}</small>` : ''}</button>`;
  }

  function controllerHtml(s) {
    const v = s.view || { status: '', buttons: [] };
    const parts = [];
    if (v.me) parts.push(`<div class="phme" style="--c:${v.me.color}"><i></i><span><b>${esc(v.me.name)}</b><small>${esc(v.me.sub || '')}</small></span></div>`);
    if (s.cpuPlaying) {
      parts.push(`<div class="phask"><h2>The computer is playing for you</h2><p>The host handed your seat to the CPU while you were away.</p><div class="phbtns"><button class="phbtn" type="button" ${handler(() => up({ t: 'reclaim' }))}>Take my seat back</button></div></div>`);
    }
    if (v.ask) {
      parts.push(`<div class="phask"><h2>${esc(v.ask.title)}</h2><p>${esc(v.ask.text)}</p><div class="phbtns">${v.ask.buttons.map(b => buttonHtml(b)).join('')}</div></div>`);
    }
    if (v.turn) parts.push(`<div class="phturn">${esc(v.prompt || 'Your turn!')}</div>`);
    else if (v.prompt) parts.push(`<div class="phstatus"><b>${esc(v.prompt)}</b></div>`);
    if (v.status) parts.push(`<p class="phstatus">${esc(v.status)}</p>`);
    if (v.board) parts.push(boardHtml(v.board));
    if (v.board && v.board.kind === 'words') parts.push(wordsControls(v.board));
    const buttons = v.buttons || [];
    if (buttons.length) {
      const main = !v.columns && buttons.length && !buttons[0].alt && !buttons[0].warn && !v.board;
      const html = buttons.map((b, k) => buttonHtml(b, main && k === 0 ? 'go' : '')).join('');
      parts.push(`<div class="phbtns${v.columns ? ' cols' : ''}" style="--n:${v.columns || 1};${v.me ? `--c:${v.me.color}` : ''}">${html}</div>`);
    }
    if (v.trade) parts.push(`<div class="phbtns"><button class="phbtn alt" type="button" ${handler(() => openTrade(v.trade))}>Propose a trade</button></div>`);
    if (v.list && v.list.items.length) {
      parts.push(`<div class="phlist"><h3>${esc(v.list.title)}</h3>${v.list.items.map(item => `<div class="phitem" style="--c:${item.color}"><b>${esc(item.label)}</b>${item.sub ? `<small>${esc(item.sub)}</small>` : ''}${item.buttons.length ? `<div class="phbtns">${item.buttons.map(b => buttonHtml(b)).join('')}</div>` : ''}</div>`).join('')}</div>`);
    }
    if (s.over) {
      parts.push(s.host
        ? `<div class="phcard"><h2>Game over</h2><div class="phbtns"><button class="phbtn go" type="button" ${handler(() => command('again'))}>Play again</button><button class="phbtn alt" type="button" ${handler(() => command('lobby'))}>Pick another game</button></div></div>`
        : `<div class="phcard"><h2>Game over</h2><p>${esc(s.hostName)} can start the next game.</p></div>`);
    }
    return parts.join('');
  }
