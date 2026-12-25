/* A device that fell behind plays moves faster for a while. */

let tempo = 1;

export const currentTempo = () => tempo;

export function setTempo(next) {
  tempo = next;
}
