let loading = null;

export function loadDictionary() {
  loading = loading || readWords();
  return loading;
}

/* On the server the list is a file next to this one. */
async function readPacked(url) {
  if (url.protocol !== 'file:') return (await fetch(url)).text();
  const { readFile } = await import('node:fs/promises');
  return readFile(url, 'utf8');
}

async function readWords() {
  const encoded = await readPacked(new URL('words.txt', import.meta.url));
  const packed = Uint8Array.from(atob(encoded.trim()), ch => ch.charCodeAt(0));
  const stream = new Blob([packed]).stream().pipeThrough(new DecompressionStream('gzip'));
  const text = await new Response(stream).text();
  return { ...decode(text) };
}

function decode(text) {
  const sorted = [];
  let prev = '';
  let i = 0;
  while (i < text.length) {
    const keep = text.charCodeAt(i) - 48;
    let j = i + 1;
    while (j < text.length && text.charCodeAt(j) >= 97) j++;
    const word = prev.slice(0, keep) + text.slice(i + 1, j);
    sorted.push(word);
    prev = word;
    i = j;
  }
  return { words: new Set(sorted), sorted };
}
