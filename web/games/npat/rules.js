export const clean = text => String(text || '').toLowerCase().normalize('NFD').replace(/[^a-z]/g, '');

export const fits = (text, letter) => {
  const key = clean(text);
  return key.length >= 2 && key[0] === letter.toLowerCase();
};

export function scoreRound(answers, categories, letter, struck) {
  const scores = answers.map(() => ({}));
  for (const cat of categories) {
    const counts = {};
    answers.forEach((row, pi) => {
      if (!fits(row[cat], letter) || struck(pi, cat)) return;
      const key = clean(row[cat]);
      counts[key] = (counts[key] || 0) + 1;
    });
    answers.forEach((row, pi) => {
      const ok = fits(row[cat], letter) && !struck(pi, cat);
      scores[pi][cat] = ok ? (counts[clean(row[cat])] > 1 ? 5 : 10) : 0;
    });
  }
  return scores;
}
