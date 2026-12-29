/* Room for its tilt and for the bounce as it lands. */
const MARGIN = 20;

/* A stamp near the side of the screen moves in, so all of it can be read. */
export function keepOnScreen(stamp, frame) {
  const box = stamp.getBoundingClientRect();
  const edges = frame.getBoundingClientRect();
  const scale = edges.width / frame.offsetWidth || 1;
  const middle = ((box.left + box.right) / 2 - edges.left) / scale;
  const reach = stamp.offsetWidth / 2 + MARGIN;
  const nudge = Math.max(reach, Math.min(frame.offsetWidth - reach, middle)) - middle;
  stamp.style.setProperty('--nudge', `${Math.round(nudge)}px`);
}
