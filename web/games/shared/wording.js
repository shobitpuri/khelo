export function youGrammar(text) {
  return String(text)
    .replace(/\bYou's\b/g, 'Your')
    .replace(/\bYou is\b/g, 'You are')
    .replace(/\bYou has\b/g, 'You have')
    .replace(/\bYou was\b/g, 'You were')
    .replace(/\bYou (go|pass|catch|match|finish|reach)es\b/g, 'You $1')
    .replace(/\bYou ([a-z]+[^s'])s\b/g, 'You $1')
    .replace(/([a-z,] )You(r?)\b/g, '$1you$2');
}
