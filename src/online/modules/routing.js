  /* ---------- routing ---------- */

  function leave() {
    show('');
    try {
      history.replaceState(null, '', location.pathname);
    } catch (e) {}
    showView('');
  }

  function route() {
    const params = new URLSearchParams(location.search);
    const room = params.get('room');
    const hash = location.hash.slice(1);
    if (hash === 'tv' || room || hash === 'join') {
      checked.then(ok => {
        if (ok) return;
        if (mode === 'tv') stopTv();
        if (mode === 'phone') stopPhoneLink();
        leave();
      });
    }
    if (hash === 'tv') {
      if (mode !== 'tv') startTv();
      return true;
    }
    if (room || hash === 'join') {
      if (mode !== 'phone') startPhone(room && /^[a-zA-Z]{4}$/.test(room) ? room : '');
      return true;
    }
    if (mode === 'tv') stopTv();
    if (mode === 'phone') stopPhoneLink();
    if (mode) show('');
    return false;
  }

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible') return;
    if (mode === 'tv') {
      keepAwake();
      if (tv.link) tv.link.wake();
    }
    if (mode === 'phone' && phone.link) phone.link.wake();
  });

  const checked = fetch('/healthz', { cache: 'no-store' })
    .then(r => (r.ok ? r.text() : ''))
    .then(text => text.trim() === 'ok')
    .catch(() => false)
    .then(ok => {
      available = ok;
      if (strip) strip.hidden = !ok;
      return ok;
    });
