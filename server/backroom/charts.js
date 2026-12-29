/* The two plots: minutes per hour, and time per day. */

const [WIDTH, HEIGHT, LEFT, RIGHT, TOP, BOTTOM] = [640, 200, 40, 12, 26, 28];
const FLOOR = HEIGHT - BOTTOM;
const ROOM = WIDTH - LEFT - RIGHT;
const STEPS = [1, 2, 5, 10, 15, 30, 60, 120, 300, 600, 1200, 3000, 6000];
const LINES = 3;

export const esc = text => String(text).replace(/[&<>"']/g, letter => `&#${letter.charCodeAt(0)};`);

export function nice(seconds) {
  const minutes = Math.round(seconds / 60);
  if (seconds && !minutes) return `${Math.round(seconds)} s`;
  if (minutes < 60) return `${minutes} m`;
  const [hours, rest] = [Math.floor(minutes / 60), minutes % 60];
  return rest ? `${hours} h ${rest} m` : `${hours} h`;
}

/* Round numbers beside the plot, in minutes or hours. */
function scale(most) {
  const minutes = Math.max(most / 60, 1);
  const step = STEPS.find(size => size * LINES >= minutes) || Math.ceil(minutes / LINES / 60) * 60;
  const top = Math.ceil(minutes / step) * step;
  const lines = Array.from({ length: Math.round(top / step) + 1 }, (_, i) => i * step);
  const y = seconds => FLOOR - seconds / 60 / top * (FLOOR - TOP);
  const name = value => (value && top >= 120 ? `${+(value / 60).toFixed(1)} h` : value || !lines[1] ? `${value} m` : '0');
  const rules = lines.map(value => `<path class="rule" d="M${LEFT} ${y(value * 60)}H${WIDTH - RIGHT}"/><text x="${LEFT - 6}" y="${y(value * 60) + 4}" text-anchor="end">${name(value)}</text>`).join('');
  return { y, rules };
}

const plot = (label, inside) => `<svg class="plot" viewBox="0 0 ${WIDTH} ${HEIGHT}" role="img" aria-label="${esc(label)}">${inside}</svg>`;

const spot = (x, width, title, lines) => `<rect class="spot" x="${x}" y="${TOP - 16}" width="${width}" height="${FLOOR - TOP + 16}" data-tip="${esc([title, ...lines].join('|'))}"/>`;

function bar(x, width, y, top) {
  const tall = FLOOR - y;
  if (tall <= 0) return '';
  const round = Math.min(4, tall);
  return `<path class="bar${top ? ' top' : ''}" d="M${x} ${FLOOR}V${y + round}q0 ${-round} ${round} ${-round}h${width - 2 * round}q${round} 0 ${round} ${round}V${FLOOR}Z"/>`;
}

const HOURS_NAMED = [0, 6, 12, 18, 23];
const clock = hour => `${hour}:00`;

export function hoursPlot(hours, usual) {
  const slot = ROOM / 24;
  const { y, rules } = scale(Math.max(...hours, ...(usual || [])));
  const best = hours.indexOf(Math.max(...hours));
  const x = hour => LEFT + hour * slot;
  const bars = hours.map((seconds, hour) => bar(x(hour) + 3, slot - 6, y(seconds), hour === best)).join('');
  const line = usual ? `<path class="usual" d="${usual.map((seconds, hour) => `${hour ? 'L' : 'M'}${x(hour) + slot / 2} ${y(seconds)}`).join('')}"/>` : '';
  const value = hours[best] ? `<text class="value" x="${x(best) + slot / 2}" y="${y(hours[best]) - 7}" text-anchor="middle">${nice(hours[best])}</text>` : '';
  const names = HOURS_NAMED.map(hour => `<text x="${x(hour) + slot / 2}" y="${HEIGHT - 8}" text-anchor="middle">${clock(hour)}</text>`).join('');
  const spots = hours.map((seconds, hour) => spot(x(hour), slot, `${clock(hour)} to ${clock(hour + 1)}`, [`${nice(seconds)} played`, ...(usual ? [`usually ${nice(usual[hour])}`] : [])])).join('');
  const label = hours[best] ? `Busiest from ${clock(best)} to ${clock(best + 1)}, with ${nice(hours[best])}` : 'Nobody played yet';
  return plot(label, rules + bars + line + value + names + spots);
}

export function daysPlot(days, nameOf) {
  const last = days.length - 1;
  const { y, rules } = scale(Math.max(...days.map(({ seconds }) => seconds)));
  const x = i => LEFT + 6 + i * (ROOM - 12) / last;
  const points = days.map(({ seconds }, i) => `${x(i)} ${y(seconds)}`);
  const today = days[last].seconds;
  const inside = [
    rules,
    `<path class="area" d="M${x(0)} ${FLOOR}L${points.join('L')}V${FLOOR}Z"/>`,
    `<path class="line" d="M${points.join('L')}"/>`,
    `<circle class="dot" cx="${x(last)}" cy="${y(today)}" r="5"/>`,
    `<text class="value" x="${x(last)}" y="${y(today) - 11}" text-anchor="end">${nice(today)}</text>`,
    `<text x="${LEFT}" y="${HEIGHT - 8}">${esc(nameOf(days[0].day))}</text><text x="${WIDTH - RIGHT}" y="${HEIGHT - 8}" text-anchor="end">Today</text>`,
    ...days.map(({ day, seconds }, i) => spot(x(i) - 10, 20, i === last ? 'Today' : nameOf(day), [`${nice(seconds)} played`]))
  ];
  return plot(`Time played each day. Today ${nice(today)}`, inside.join(''));
}
