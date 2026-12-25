/* One sound switch for the whole device: Home, every game and the big screen. */

const KEY = 'khelo-muted';
const ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z"/><path class="waves" d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11"/><path class="cross" d="M16 9.5l5 5M21 9.5l-5 5"/></svg>';

const listeners = new Set();
let quietByDefault = false;

function chosen() {
  try {
    return localStorage.getItem(KEY);
  } catch (e) {
    return null;
  }
}

export const isMuted = () => (chosen() === null ? quietByDefault : chosen() === 'yes');

const tellEveryone = () => listeners.forEach(listener => listener());

export function setMuted(muted) {
  try {
    localStorage.setItem(KEY, muted ? 'yes' : 'no');
  } catch (e) {
    quietByDefault = muted;
  }
  tellEveryone();
}

/* A guest's device stays quiet until its owner chooses. */
export function stayQuiet(quiet) {
  quietByDefault = quiet;
  tellEveryone();
}

export function bindSoundButton(button) {
  button.innerHTML = ICON;
  button.setAttribute('aria-label', 'Sound');
  const show = () => {
    button.setAttribute('aria-pressed', String(!isMuted()));
    button.title = isMuted() ? 'Turn sound on' : 'Turn sound off';
  };
  let seen = false;
  const watch = () => {
    if (seen && !button.isConnected) listeners.delete(watch);
    else show();
    seen = seen || button.isConnected;
  };
  button.addEventListener('click', () => setMuted(!isMuted()));
  listeners.add(watch);
  show();
}

const isTyping = event => event.composedPath()[0].matches?.('input, textarea');

if (typeof document !== 'undefined') {
  addEventListener('storage', event => { if (event.key === KEY) tellEveryone(); });
  document.addEventListener('keydown', event => {
    if (event.key.toLowerCase() === 'm' && !event.ctrlKey && !event.metaKey && !event.altKey && !isTyping(event)) setMuted(!isMuted());
  });
}
