import crypto from 'node:crypto';
import { promisify } from 'node:util';

/* Passwords are kept as scrypt hashes, codes and tokens as SHA-256: those are long and random already. */

const scrypt = promisify(crypto.scrypt);
const COST = { N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };
const LENGTH = 32;
const AT_ONCE = 2;
const LETTERS = 'BCDFGHJKLMNPQRSTVWXZ23456789';
const SHORTEST = 8;
const LONGEST = 200;
const COMMON = new Set('password password1 password123 passw0rd 12345678 123456789 1234567890 123123123 11111111 00000000 87654321 88888888 qwertyui qwerty12 qwerty123 qwertyuiop asdfghjk asdfghjkl 1qaz2wsx abcd1234 abc12345 abcdefgh iloveyou sunshine princess football baseball superman welcome1 letmein1 trustno1 starwars whatever computer michelle jennifer india123 india@123 krishna1 ganesh123 lakshmi1 sairam123 cricket1 cricket123 khelokhelo khelo123 khelo1234'.split(' '));

export const digest = text => crypto.createHash('sha256').update(text).digest();
export const newToken = () => crypto.randomBytes(32).toString('base64url');

/* Hashing takes 32 MB each: two at a time, the others wait in line. */
let busy = 0;
const waiting = [];

async function inLine(work) {
  if (busy >= AT_ONCE) await new Promise(go => { waiting.push(go); });
  busy += 1;
  try {
    return await work();
  } finally {
    busy -= 1;
    if (waiting.length) waiting.shift()();
  }
}

const hashWith = (password, salt) => inLine(() => scrypt(password.normalize('NFKC'), salt, LENGTH, COST));

export async function hashPassword(password) {
  const salt = crypto.randomBytes(16);
  const hash = await hashWith(password, salt);
  return `scrypt.${salt.toString('base64url')}.${hash.toString('base64url')}`;
}

const NOBODY = `scrypt.${crypto.randomBytes(16).toString('base64url')}.${crypto.randomBytes(LENGTH).toString('base64url')}`;

/* Takes as long when nobody has that name. */
export async function fitsPassword(password, kept) {
  const [, salt, hash] = (kept || NOBODY).split('.');
  const tried = await hashWith(password, Buffer.from(salt, 'base64url'));
  return crypto.timingSafeEqual(tried, Buffer.from(hash, 'base64url')) && !!kept;
}

/* What is wrong with a new password, or nothing. */
export function passwordProblem(password, name) {
  if (typeof password !== 'string' || password.length < SHORTEST) return `Use at least ${SHORTEST} characters.`;
  if (password.length > LONGEST) return 'That is too long.';
  const plain = password.toLowerCase();
  if (COMMON.has(plain) || /^(.)\1+$/.test(plain)) return 'That one is easy to guess. Try three words in a row.';
  if (name && (plain === name.toLowerCase() || plain.replace(/\d+$/, '') === name.toLowerCase())) return 'Don\u2019t use your name as the password.';
  return '';
}

/* Codes are read out and typed over: no vowels, no look-alikes. */
export function newCode(groups) {
  const part = () => Array.from({ length: 4 }, () => LETTERS[crypto.randomInt(LETTERS.length)]).join('');
  return Array.from({ length: groups }, part).join('-');
}

export const codeDigest = code => digest(String(code).toUpperCase().replace(/[^A-Z0-9]/g, ''));
export const same = (one, other) => !!one && !!other && one.length === other.length && crypto.timingSafeEqual(one, other);
