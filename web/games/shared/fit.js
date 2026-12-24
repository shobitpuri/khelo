const touchScreen = matchMedia('(pointer: coarse)');

export function fitToScreen(host) {
  if (!touchScreen.matches) return;
  const body = host.shadowRoot.querySelector('.gamebody');
  host.classList.add('fit');
  keepInside(body, body.querySelector(':scope > main'), () => true);
}

export function keepInside(frame, content, active) {
  const fit = () => {
    if (!content.offsetHeight) return;
    if (!active()) {
      content.style.transform = '';
      return;
    }
    const reserve = parseFloat(getComputedStyle(content.parentElement).paddingBottom) || 0;
    const room = frame.getBoundingClientRect().bottom - reserve - content.getBoundingClientRect().top;
    const scale = Math.min(1, room / content.offsetHeight);
    content.style.transform = scale < 1 ? `scale(${scale})` : '';
  };
  const watcher = new ResizeObserver(fit);
  watcher.observe(content);
  watcher.observe(frame);
  return fit;
}
