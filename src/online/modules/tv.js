  /* ---------- TV ---------- */

  const tv = {
    link: null,
    code: '',
    key: '',
    players: [],
    settings: { game: 'ludo', cpus: 0, level: 2 },
    phase: 'lobby',
    playing: '',
    round: 0,
    seats: [],
    instances: {},
    sent: {},
    lastReact: {},
    banners: [],
    bannerOn: false,
    syncTimer: 0,
    poll: 0,
    lock: null
  };

  function saveTv() {
    writeJson(TV_KEY, { code: tv.code, key: tv.key, settings: tv.settings, phase: tv.phase, playing: tv.playing, round: tv.round, seats: tv.seats, players: tv.players.map(p => ({ id: p.id, name: p.name })) });
  }

  function hostId() {
    const host = tv.players.find(p => p.online);
    return host ? host.id : '';
  }

  function humansFor(game) {
    const online = tv.players.filter(p => p.online);
    return online.slice(0, RULES[game].max);
  }

  function seatCount() {
    return humansFor(tv.settings.game).length + tv.settings.cpus;
  }

  function startProblem() {
    const game = tv.settings.game;
    const rule = RULES[game];
    const title = GAMES[game].title;
    const total = seatCount();
    if (!humansFor(game).length) return 'Waiting for someone to join.';
    if (total < rule.min) return `${title} needs ${rule.min} players. Add a CPU player or wait for a friend.`;
    if (total > rule.max) return `${title} takes at most ${rule.max} players.`;
    if (rule.counts && !rule.counts.includes(total)) return `${title} is for ${rule.counts.join(', ')} players. You have ${total}.`;
    return '';
  }

  function savedGame(id) {
    const saved = readJson(GAMES[id].key + '-online');
    return saved && saved.game;
  }

  function gameOver() {
    if (tv.phase !== 'game') return false;
    const game = savedGame(tv.playing);
    return !!(game && (game.over || game.result));
  }

  function ensureInstance(id) {
    if (tv.instances[id]) return tv.instances[id];
    const host = document.createElement('div');
    host.className = 'gamehost online';
    host.hidden = true;
    $o('tvGame').appendChild(host);
    const root = host.attachShadow({ mode: 'open' });
    root.appendChild(document.getElementById('tpl-' + id).content.cloneNode(true));
    const ctx = {
      active: () => mode === 'tv' && tv.phase === 'game' && tv.playing === id,
      home: () => {},
      online: { active: true, changed: scheduleSync, event: queueBanner, adapter: null }
    };
    window.GAME_CODE[id](root, ctx);
    tv.instances[id] = { host, ctx };
    ctx.boot();
    return tv.instances[id];
  }

  function adapter() {
    return tv.instances[tv.playing] ? tv.instances[tv.playing].ctx.online.adapter : null;
  }

  function showGame() {
    for (const id in tv.instances) tv.instances[id].host.hidden = !(tv.phase === 'game' && id === tv.playing);
    $o('tvLobby').hidden = tv.phase === 'game';
    if (tv.phase === 'game') {
      flashHud();
      tv.instances[tv.playing].ctx.resume();
    } else {
      $o('tvHud').hidden = true;
    }
    renderTv();
  }

  function flashHud() {
    $o('tvHud').hidden = false;
    clearTimeout(tv.hudTimer);
    tv.hudTimer = setTimeout(() => { $o('tvHud').hidden = true; }, 12000);
  }

  function startGame() {
    if (startProblem()) return;
    const game = tv.settings.game;
    const humans = humansFor(game);
    const turn = tv.round % humans.length;
    const order = humans.slice(turn).concat(humans.slice(0, turn));
    const seats = order.map(p => ({ id: p.id, name: p.name, cpu: false, cpuFor: false }));
    for (let k = 1; k <= tv.settings.cpus; k++) seats.push({ id: 'cpu' + k, name: 'CPU ' + k, cpu: true, cpuFor: false });
    tv.round += 1;
    tv.seats = seats;
    tv.playing = game;
    tv.phase = 'game';
    const instance = ensureInstance(game);
    instance.ctx.online.adapter.start(seats.map(s => ({ id: s.id, name: s.name, cpu: s.cpu })), { level: tv.settings.level });
    tv.banners = [];
    showGame();
    saveTv();
    scheduleSync();
  }

  function backToLobby() {
    tv.phase = 'lobby';
    tv.players = tv.players.filter(p => p.online);
    tv.seats = [];
    showGame();
    saveTv();
    scheduleSync();
  }

  function setCpuFor(id, on) {
    const seat = tv.seats.find(s => s.id === id && !s.cpu);
    const game = adapter();
    if (!seat || !game) return;
    seat.cpuFor = on;
    game.setCpu(id, on);
    saveTv();
    renderTv();
  }

  function hostCommand(command) {
    const rule = RULES[tv.settings.game];
    if (command.cmd === 'game' && tv.phase === 'lobby' && RULES[command.game]) {
      tv.settings.game = command.game;
      const room = RULES[command.game].max - humansFor(command.game).length;
      tv.settings.cpus = Math.max(0, Math.min(tv.settings.cpus, room));
      if (humansFor(command.game).length + tv.settings.cpus < RULES[command.game].min) tv.settings.cpus = Math.max(0, RULES[command.game].min - humansFor(command.game).length);
    }
    if (command.cmd === 'cpus' && tv.phase === 'lobby' && Number.isInteger(command.n)) {
      tv.settings.cpus = Math.max(0, Math.min(command.n, rule.max - humansFor(tv.settings.game).length));
    }
    if (command.cmd === 'level' && [1, 2, 3].includes(command.level)) tv.settings.level = command.level;
    if (command.cmd === 'start' && tv.phase === 'lobby') startGame();
    if (command.cmd === 'again' && tv.phase === 'game') startGame();
    if (command.cmd === 'lobby') backToLobby();
    if (command.cmd === 'cpuFor' && tv.phase === 'game') setCpuFor(command.id, true);
    saveTv();
    renderTv();
  }

  function handleUp(id, data) {
    const player = tv.players.find(p => p.id === id);
    if (!player || !data) return;
    if (data.t === 'act' && tv.phase === 'game' && data.act && typeof data.act === 'object') {
      const seat = tv.seats.find(s => s.id === id);
      if (seat && !seat.cpuFor) adapter().act(id, data.act);
    }
    if (data.t === 'react' && REACTIONS[data.i]) {
      const now = Date.now();
      if (now - (tv.lastReact[id] || 0) > 350) {
        tv.lastReact[id] = now;
        floatReaction(REACTIONS[data.i], player.name);
      }
    }
    if (data.t === 'reclaim' && tv.phase === 'game') setCpuFor(id, false);
    if (data.t === 'host' && id === hostId()) hostCommand(data);
    scheduleSync();
  }

  function tvMessage(m) {
    if (m.t === 'room') {
      const fresh = m.code !== tv.code;
      tv.code = m.code;
      tv.key = m.key;
      if (fresh) {
        tv.players = [];
        tv.phase = 'lobby';
        tv.seats = [];
      }
      for (const known of m.players || []) {
        let player = tv.players.find(p => p.id === known.id);
        if (!player) {
          player = { id: known.id, name: known.name };
          tv.players.push(player);
        }
        player.online = known.online;
      }
      tv.sent = {};
      $o('tvNote').hidden = true;
      drawQr();
      showGame();
      saveTv();
      scheduleSync();
    }
    if (m.t === 'join') {
      let player = tv.players.find(p => p.id === m.id);
      if (!player) {
        player = { id: m.id };
        tv.players.push(player);
      }
      player.name = m.name;
      player.online = true;
      if (tv.phase === 'game') flashHud();
      delete tv.sent[m.id];
      renderTv();
      saveTv();
      scheduleSync();
    }
    if (m.t === 'left') {
      const player = tv.players.find(p => p.id === m.id);
      if (player) player.online = false;
      delete tv.sent[m.id];
      renderTv();
      scheduleSync();
    }
    if (m.t === 'up') handleUp(m.id, m.data);
    if (m.t === 'closed') {
      $o('tvNote').hidden = false;
      $o('tvNote').textContent = m.code === 4000 ? 'This room is now open on another screen.' : 'Reconnecting to the game server…';
    }
  }

  function phoneState(id) {
    const host = hostId();
    const seat = tv.seats.find(s => s.id === id);
    const game = tv.settings.game;
    const state = {
      code: tv.code,
      phase: tv.phase,
      host: id === host,
      hostName: (tv.players.find(p => p.id === host) || {}).name || '',
      players: tv.players.filter(p => p.online || tv.phase === 'game').map(p => ({ name: p.name, online: !!p.online, host: p.id === host })),
      settings: tv.settings,
      rule: RULES[game],
      humans: humansFor(game).length,
      problem: startProblem()
    };
    if (tv.phase === 'game') {
      state.playing = tv.playing;
      state.seated = !!seat;
      state.cpuPlaying = !!(seat && seat.cpuFor);
      state.over = gameOver();
      state.view = seat ? adapter().view(id) : null;
      if (!seat) {
        const view = adapter().view('');
        state.status = view ? view.status : '';
      }
      if (id === host) {
        state.seats = tv.seats.filter(s => !s.cpu).map(s => {
          const player = tv.players.find(p => p.id === s.id);
          return { id: s.id, name: s.name, online: !!(player && player.online), cpuFor: s.cpuFor };
        });
      }
    }
    return state;
  }

  function sync() {
    tv.syncTimer = 0;
    if (mode !== 'tv' || !tv.link) return;
    for (const player of tv.players) {
      if (!player.online) continue;
      const json = JSON.stringify(phoneState(player.id));
      if (tv.sent[player.id] === json) continue;
      tv.sent[player.id] = json;
      tv.link.send({ t: 'to', id: player.id, data: { t: 'state', s: JSON.parse(json) } });
    }
    renderOffline();
  }

  function scheduleSync() {
    if (!tv.syncTimer) tv.syncTimer = setTimeout(sync, 30);
  }

  function drawQr() {
    if (!tv.code) return;
    const url = joinUrl(tv.code);
    $o('tvQr').innerHTML = qrSvg(url);
    $o('tvMiniQr').innerHTML = qrSvg(url);
    $o('tvCode').textContent = tv.code;
    $o('tvMiniCode').textContent = tv.code;
    $o('tvUrl').textContent = location.host;
  }

  function renderTv() {
    if (mode !== 'tv') return;
    const game = tv.settings.game;
    const rule = RULES[game];
    const art = document.querySelector(`#card-${game} .art`);
    const humans = humansFor(game).length;
    const seatsText = humans ? `${humans} ${humans === 1 ? 'player' : 'players'}${tv.settings.cpus ? ` + ${tv.settings.cpus} CPU` : ''}` : `${rule.min === rule.max ? rule.min : rule.min + ' to ' + rule.max} players`;
    $o('tvGameCard').innerHTML = `${art ? art.outerHTML : ''}<div><h1>${esc(GAMES[game].title)}</h1><p>${seatsText}</p></div>`;
    const host = hostId();
    const hostPlayer = tv.players.find(p => p.id === host);
    const problem = startProblem();
    $o('tvStatus').textContent = !tv.players.some(p => p.online) ? 'Scan the code to join. The first phone in is the host.' : problem && problem !== 'Waiting for someone to join.' ? problem : `${hostPlayer.name} picks the game and starts it from their phone.`;
    const seated = humansFor(game).map(p => p.id);
    const shown = tv.phase === 'lobby' ? tv.players.filter(p => p.online) : tv.players;
    const items = shown.map((p, i) => {
      const classes = [p.online ? '' : 'off', p.online && !seated.includes(p.id) ? 'watch' : ''].join(' ');
      const tag = p.id === host ? ' 👑' : '';
      const note = !p.online ? '<small>offline</small>' : seated.includes(p.id) ? '' : '<small>watching</small>';
      return `<li class="${classes}" style="--c:${SEAT_COLORS[i % SEAT_COLORS.length]}"><i></i>${esc(p.name)}${tag}${note}</li>`;
    });
    if (!shown.length) items.push('<li class="empty">Nobody here yet</li>');
    $o('tvPlayers').innerHTML = items.join('');
    renderOffline();
  }

  function renderOffline() {
    if (tv.phase !== 'game') {
      $o('tvOffline').hidden = true;
      return;
    }
    const missing = tv.seats.filter(s => !s.cpu && !s.cpuFor && !(tv.players.find(p => p.id === s.id) || {}).online);
    $o('tvOffline').hidden = !missing.length;
    $o('tvOffline').innerHTML = missing.map(s => `<span>📵 ${esc(s.name)} is offline</span>`).join('');
  }

  /* ---------- big moments ---------- */

  let audio = null;

  function fanfare(win) {
    try {
      audio = audio || new (window.AudioContext || window.webkitAudioContext)();
      if (audio.state === 'suspended') audio.resume();
      const notes = win ? [523, 659, 784, 1047, 784, 1047] : [392, 523, 659, 784];
      notes.forEach((freq, k) => {
        const osc = audio.createOscillator();
        const gain = audio.createGain();
        const at = audio.currentTime + k * (win ? 0.13 : 0.08);
        osc.type = 'square';
        osc.frequency.value = freq;
        gain.gain.setValueAtTime(0.0001, at);
        gain.gain.exponentialRampToValueAtTime(0.12, at + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, at + (win ? 0.3 : 0.18));
        osc.connect(gain).connect(audio.destination);
        osc.start(at);
        osc.stop(at + 0.35);
      });
    } catch (e) {}
  }

  function queueBanner(event) {
    if (mode !== 'tv' || !event) return;
    tv.banners.push(event);
    if (tv.banners.length > 4) tv.banners.splice(tv.banners.findIndex(b => !b.win), 1);
    if (tv.link) tv.link.send({ t: 'all', data: { t: 'event', big: event.big, text: event.text, color: event.color, ids: event.ids || [] } });
    if (!tv.bannerOn) nextBanner();
  }

  function nextBanner() {
    const event = tv.banners.shift();
    const banner = $o('tvBanner');
    if (!event) {
      tv.bannerOn = false;
      return;
    }
    tv.bannerOn = true;
    $o('tvBig').textContent = event.big;
    $o('tvText').textContent = event.text || '';
    banner.style.setProperty('--c', event.color || '#8b45c7');
    banner.classList.toggle('win', !!event.win);
    banner.classList.remove('out');
    banner.hidden = false;
    tvEl.classList.remove('shake');
    void tvEl.offsetWidth;
    tvEl.classList.add('shake');
    fanfare(event.win);
    setTimeout(() => {
      banner.classList.add('out');
      setTimeout(() => {
        banner.hidden = true;
        nextBanner();
      }, 340);
    }, event.win ? 3600 : 2100);
  }

  function floatReaction(emoji, name) {
    const box = $o('tvReacts');
    if (box.childElementCount > 30) return;
    const el = document.createElement('div');
    el.className = 'tvreact';
    el.style.left = (6 + Math.random() * 84) + '%';
    el.style.setProperty('--dx', (Math.random() * 16 - 8) + 'vw');
    el.innerHTML = `<b>${emoji}</b><small>${esc(name)}</small>`;
    box.appendChild(el);
    setTimeout(() => el.remove(), 3300);
  }

  async function keepAwake() {
    try {
      if (mode === 'tv' && navigator.wakeLock && document.visibilityState === 'visible') tv.lock = await navigator.wakeLock.request('screen');
    } catch (e) {}
  }

  function startTv() {
    show('tv');
    const saved = readJson(TV_KEY);
    if (saved && saved.code) {
      Object.assign(tv, { code: saved.code, key: saved.key, settings: { ...tv.settings, ...saved.settings }, phase: saved.phase, playing: saved.playing, round: saved.round || 0, seats: saved.seats || [] });
      tv.players = (saved.players || []).map(p => ({ id: p.id, name: p.name, online: false }));
      if (tv.phase === 'game') {
        const game = savedGame(tv.playing);
        if (game && GAMES[tv.playing]) ensureInstance(tv.playing);
        else tv.phase = 'lobby';
      }
    }
    showGame();
    drawQr();
    tv.link = createLink(() => ({ t: 'host', code: tv.code, key: tv.key }), tvMessage);
    tv.poll = setInterval(sync, 500);
    keepAwake();
  }

  function stopTv() {
    if (tv.link) tv.link.stop();
    tv.link = null;
    clearInterval(tv.poll);
    tv.phase = 'lobby';
    for (const id in tv.instances) tv.instances[id].host.hidden = true;
    writeJson(TV_KEY, null);
    tv.code = '';
    tv.key = '';
    tv.players = [];
    try {
      if (tv.lock) tv.lock.release();
    } catch (e) {}
  }

  $o('tvClose').addEventListener('click', () => {
    stopTv();
    leave();
  });
