import { AWARDS } from '../../engine/awards.js';
import { esc } from '../../games/shared/util.js';
import { showNotice } from '../notices.js';
import { labelHtml } from './parts.js';

/* Achievements that are new, on one card. */
export function showAwards(ids) {
  const [first, ...more] = ids.map(id => AWARDS.find(award => award.id === id)).filter(Boolean);
  if (!first) return;
  showNotice({
    picture: labelHtml(first.label),
    title: `${esc(first.title)}${more.length ? ` and ${more.length} more` : ''}`,
    text: more.length ? 'New achievements' : 'New achievement',
    open: () => { location.hash = '#me'; }
  });
}
