/* The pictures: Microsoft's Fluent Emoji (MIT, see LICENSE.txt), on one sheet. */

const NAMES = 'abacus apple auto baby balloon beach boat bolt bottle boxes bridge camel camera candle cap cat chair chart city cloud clover cow crane cricket cup curry dance dice dog elephant firecracker fish flag flats fort gift glasses goat guitar headphone heart hospital house hut jar kite laptop light lotus mask mic moon mountain noodles office oldhouse palm parrot paw peacock phone pigeon pine plane plate popcorn pram rabbit rain receipt ribbon ring robot rocket rupee sail sari scales school scooter ship sleep stadium stethoscope stop sunflower tea temple tent tractor train tree trophy tulip turtle tv video whale wheel'.split(' ');
const COLUMNS = 10;
const ROWS = 10;
const SHEET = new URL('pictures.webp', import.meta.url).href;

const placeOf = name => {
  const k = Math.max(0, NAMES.indexOf(name));
  return [k % COLUMNS, Math.floor(k / COLUMNS)];
};

export const hasPicture = name => NAMES.includes(name);

export function pictureHtml(name) {
  const [column, row] = placeOf(name);
  return `<i class="zpic" style="background-image:url(${SHEET});background-position:${100 * column / (COLUMNS - 1)}% ${100 * row / (ROWS - 1)}%" aria-hidden="true"></i>`;
}

/* Inside a drawing: centred on x and y. */
export function pictureSvg(name, x, y, size) {
  const [column, row] = placeOf(name);
  return `<svg x="${x - size / 2}" y="${y - size / 2}" width="${size}" height="${size}" viewBox="${column} ${row} 1 1"><image href="${SHEET}" width="${COLUMNS}" height="${ROWS}"/></svg>`;
}
