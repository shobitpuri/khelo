/* Moves are shown faster when a device fell behind, or when CPU players are on Turbo. */

let tempo = 1;
let frame = 0;

export const currentTempo = () => tempo;

function hurryAnimations(root) {
  cancelAnimationFrame(frame);
  for (const animation of root.getAnimations()) animation.playbackRate = tempo;
  if (tempo !== 1) frame = requestAnimationFrame(() => hurryAnimations(root));
}

export function setTempo(next, root) {
  const same = next === 1 && tempo === 1;
  tempo = next;
  if (root && !same) hurryAnimations(root);
}
