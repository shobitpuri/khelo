  const RULES = {
    ludo: { min: 2, max: 4 },
    snakes: { min: 2, max: 4 },
    business: { min: 2, max: 4 },
    chess: { min: 2, max: 2, levels: true },
    wordtiles: { min: 2, max: 4, levels: true },
    checkers: { min: 2, max: 6, counts: [2, 3, 4, 6] },
    connect4: { min: 2, max: 2, levels: true },
    clash: { min: 2, max: 8, levels: true },
    bluff: { min: 2, max: 6, levels: true },
    donkey: { min: 3, max: 6, levels: true },
    tambola: { min: 2, max: 12 },
    seep: { min: 2, max: 4, counts: [2, 4], levels: true }
  };
  const LEVELS = [['Easy', 1], ['Medium', 2], ['Hard', 3]];
  const REACTIONS = ['😂', '🔥', '😱', '👏', '😡', '🎉'];
  const SEAT_COLORS = ['#e03a3e', '#1e9e57', '#f5b800', '#2563e0', '#8b45c7', '#f0781e'];
  const TV_KEY = 'khelo-tv';
  const PHONE_KEY = 'khelo-phone';

  const strip = document.getElementById('onlineStrip');
  const shellEl = document.getElementById('online');
  const tvEl = document.getElementById('tv');
  const phoneEl = document.getElementById('phone');
  const $o = id => document.getElementById(id);
  const esc = s => String(s).replace(/[&<>"']/g, ch => '&#' + ch.charCodeAt(0) + ';');
  let mode = '';
  let available = false;

  function readJson(key) {
    try {
      return JSON.parse(localStorage.getItem(key)) || null;
    } catch (e) {
      return null;
    }
  }

  function writeJson(key, value) {
    try {
      if (value === null) localStorage.removeItem(key);
      else localStorage.setItem(key, JSON.stringify(value));
    } catch (e) {}
  }

  function socketUrl() {
    return (location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/ws';
  }

  function joinUrl(code) {
    return location.origin + '/?room=' + code;
  }

  function qrSvg(text) {
    const qr = qrcode(0, 'M');
    qr.addData(text);
    qr.make();
    return qr.createSvgTag({ cellSize: 4, margin: 2, scalable: true });
  }

  function createLink(hello, onMessage) {
    let socket = null;
    let wait = 500;
    let stopped = false;
    let timer = 0;

    function open() {
      clearTimeout(timer);
      socket = new WebSocket(socketUrl());
      socket.onopen = () => {
        wait = 500;
        send(hello());
      };
      socket.onmessage = e => {
        let message;
        try {
          message = JSON.parse(e.data);
        } catch (err) {
          return;
        }
        onMessage(message);
      };
      socket.onclose = e => {
        if (stopped) return;
        onMessage({ t: 'closed', code: e.code });
        if (e.code >= 4000 && e.code < 4010) return;
        timer = setTimeout(open, wait);
        wait = Math.min(wait * 2, 5000);
      };
    }

    function send(message) {
      if (socket && socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify(message));
    }

    function wake() {
      if (!stopped && socket && socket.readyState > WebSocket.OPEN) open();
    }

    function stop() {
      stopped = true;
      clearTimeout(timer);
      if (socket) socket.close();
    }

    open();
    return { send, wake, stop };
  }

  function show(which) {
    mode = which;
    shellEl.hidden = !which;
    tvEl.hidden = which !== 'tv';
    phoneEl.hidden = which !== 'phone';
    document.getElementById('menu').hidden = !!which || document.getElementById('menu').hidden;
    if (which) {
      showView('');
      document.getElementById('menu').hidden = true;
    }
  }
