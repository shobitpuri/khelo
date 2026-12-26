/* The difference between two states, as small as it needs to be. A list also says its length, under '#'. */

const isBox = value => value !== null && typeof value === 'object';
const sameKind = (a, b) => isBox(a) && isBox(b) && Array.isArray(a) === Array.isArray(b);

function listDiff(before, after) {
  const changes = before.length === after.length ? {} : { '#': after.length };
  let count = 0;
  after.forEach((value, i) => {
    const change = i < before.length ? diff(before[i], value) : [value];
    if (change === undefined) return;
    changes[i] = change;
    count += 1;
  });
  if (count * 2 > after.length) return [after];
  return Object.keys(changes).length ? changes : undefined;
}

export function diff(before, after) {
  if (before === after) return undefined;
  if (!sameKind(before, after)) return [after];
  if (Array.isArray(after)) return listDiff(before, after);
  const changes = {};
  for (const key of Object.keys(after)) {
    const change = after[key] === undefined ? undefined : key in before ? diff(before[key], after[key]) : [after[key]];
    if (change !== undefined) changes[key] = change;
  }
  const gone = Object.keys(before).filter(key => after[key] === undefined && before[key] !== undefined);
  if (gone.length) changes['-'] = gone;
  return Object.keys(changes).length ? changes : undefined;
}

export function patch(before, change) {
  if (change === undefined || change === null) return before;
  if (Array.isArray(change)) return change[0];
  const after = Array.isArray(before) ? before.slice(0, change['#'] ?? before.length) : { ...before };
  for (const key of Object.keys(change)) {
    if (key === '#') continue;
    if (key === '-') change['-'].forEach(name => { delete after[name]; });
    else after[key] = patch(after[key], change[key]);
  }
  return after;
}
