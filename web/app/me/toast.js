import { createSounds } from '../../games/shared/sounds.js';
import { esc } from '../../games/shared/util.js';
import { pictureHtml } from '../../games/zindagi/pictures.js';
import { AWARDS } from '../../engine/awards.js';

/* A small label comes down from the top: an achievement, one after another. Nothing waits for it. */

const SHOWN_MS = 3600;
const box = document.getElementById('meToast');
const sounds = createSounds();
const line = [];
let showing = false;

const wait = ms => new Promise(done => setTimeout(done, ms));

async function show() {
  if (showing) return;
  showing = true;
  while (line.length) {
    const [{ title, picture }, ...more] = line.splice(0);
    box.innerHTML = `${pictureHtml(picture)}<span><small>${more.length ? `${more.length + 1} achievements` : 'Achievement'}</small><b>${esc(title)}${more.length ? ' and more' : ''}</b></span>`;
    box.classList.add('shown');
    sounds.play('stamp', 0.7);
    await wait(SHOWN_MS);
    box.classList.remove('shown');
    await wait(400);
  }
  showing = false;
}

export function showAwards(ids) {
  line.push(...ids.map(id => AWARDS.find(award => award.id === id)).filter(Boolean));
  show();
}
