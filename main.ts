// Fastest Top-10 Word Frequency Sprint in Node.
//
// Reads the single /input/<id>.in file (lowercase ASCII words separated by
// whitespace) and writes the 10 most frequent words to /output/<id>.out,
// one per line as "<word> <count>", count descending then word ascending.
//
// Strategy (least CPU): one byte scan over the raw Buffer, no string
// allocation per word and no regex. Each word is packed exactly into
// numbers: 5 bits per letter with a sentinel leading 1, so the first 10
// letters form one exact integer (< 2^51) and letters 11-16 form a second
// integer normalised so numeric order matches lexicographic order. Words
// of up to 3 letters count in a direct-indexed Int32Array; longer words
// count in a custom open-addressing hash table over typed arrays (linear
// probing, grows at 70% load). Words over 16 letters (not expected) fall
// back to a Map keyed by the sliced string. The top 10 are selected in one
// pass over the distinct entries with an insertion list, comparing counts
// first and the packed lexicographic keys only on ties, so tie-heavy
// inputs never materialise word strings. Only the winning words are
// decoded back to text.
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';

const POW = [1, 32, 1024, 32768, 1048576, 33554432, 1073741824,
  34359738368, 1099511627776, 35184372088832, 1125899906842624];

const inDir = process.env.MAKEFUN_INPUT_DIR || '/input';
const outDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';
const name = readdirSync(inDir)[0];
const buf = readFileSync(inDir + '/' + name);
const n = buf.length;

// Hash table sized from the input length; grows if distinct words demand it.
let cap = 1024;
while (cap < n / 7 && cap < 524288) cap *= 2;
let mask = cap - 1;
let keys = new Float64Array(cap);   // sentinel-packed first 10 letters
let keys2 = new Int32Array(cap);    // length (<=10) or normalised suffix key
let counts = new Int32Array(cap);
let slots = new Int32Array(cap);    // occupied slot indices, insertion order
let dn = 0;

const short = new Int32Array(65536);      // direct counts, words of <=3 letters
const shortList = new Int32Array(20000);  // their codes, first-seen order
let sn = 0;

const longWords = new Map(); // >16 letters only

function grow() {
  const ok = keys, ok2 = keys2, oc = counts, os = slots, od = dn;
  cap *= 2; mask = cap - 1;
  keys = new Float64Array(cap); keys2 = new Int32Array(cap);
  counts = new Int32Array(cap); slots = new Int32Array(cap); dn = 0;
  for (let j = 0; j < od; j++) {
    const s = os[j], k1 = ok[s], k2 = ok2[s];
    let idx = Math.imul((k1 | 0) ^ (k1 / 4294967296 | 0) ^ k2, 2654435761) & mask;
    while (keys[idx] !== 0) idx = (idx + 1) & mask;
    keys[idx] = k1; keys2[idx] = k2; counts[idx] = oc[s]; slots[dn++] = idx;
  }
}

let i = 0;
while (i < n) {
  let c = buf[i];
  if (c < 97 || c > 122) { i++; continue; }
  const start = i;
  let code = 1, code2 = 1, len = 0;
  while (i < n) {
    c = buf[i];
    if (c < 97 || c > 122) break;
    if (len < 10) code = code * 32 + (c - 96);
    else if (len < 16) code2 = code2 * 32 + (c - 96);
    len++; i++;
  }
  if (len <= 3) {
    if (++short[code] === 1) shortList[sn++] = code;
    continue;
  }
  if (len > 16) {
    const w = buf.toString('latin1', start, i);
    longWords.set(w, (longWords.get(w) | 0) + 1);
    continue;
  }
  const k1 = code;
  const k2 = len <= 10 ? len : (code2 - POW[len - 10]) * POW[16 - len];
  let idx = Math.imul((k1 | 0) ^ (k1 / 4294967296 | 0) ^ k2, 2654435761) & mask;
  while (true) {
    const kk = keys[idx];
    if (kk === 0) {
      if (dn + 1 > cap * 0.7) {
        grow();
        idx = Math.imul((k1 | 0) ^ (k1 / 4294967296 | 0) ^ k2, 2654435761) & mask;
        while (keys[idx] !== 0) idx = (idx + 1) & mask;
      }
      keys[idx] = k1; keys2[idx] = k2; counts[idx] = 1; slots[dn++] = idx;
      break;
    }
    if (kk === k1 && keys2[idx] === k2) { counts[idx]++; break; }
    idx = (idx + 1) & mask;
  }
}

// Top-10 selection: tc/tk1/tk2 sorted by count desc, then lexicographic
// packed key asc. tk1 is the first-10-letters key normalised to
// left-aligned base-32 (zero padding sorts a prefix before its extensions).
const tc = new Int32Array(10);
const tk1 = new Float64Array(10);
const tk2 = new Int32Array(10);

for (let j = 0; j < dn; j++) {
  const s = slots[j], cnt = counts[s];
  if (cnt < tc[9]) continue;
  let k1 = keys[s], k2 = keys2[s];
  if (k2 <= 10) { k1 = (k1 - POW[k2]) * POW[10 - k2]; k2 = 0; }
  else k1 -= POW[10];
  if (cnt === tc[9] && (k1 > tk1[9] || (k1 === tk1[9] && k2 >= tk2[9]))) continue;
  let p = 9;
  while (p > 0 && (cnt > tc[p - 1] ||
    (cnt === tc[p - 1] && (k1 < tk1[p - 1] || (k1 === tk1[p - 1] && k2 < tk2[p - 1]))))) p--;
  for (let q = 9; q > p; q--) { tc[q] = tc[q - 1]; tk1[q] = tk1[q - 1]; tk2[q] = tk2[q - 1]; }
  tc[p] = cnt; tk1[p] = k1; tk2[p] = k2;
}
for (let j = 0; j < sn; j++) {
  const code = shortList[j], cnt = short[code];
  if (cnt < tc[9]) continue;
  const len = code < 1024 ? 1 : code < 32768 ? 2 : 3;
  const k1 = (code - POW[len]) * POW[10 - len];
  if (cnt === tc[9] && k1 >= tk1[9]) continue;
  let p = 9;
  while (p > 0 && (cnt > tc[p - 1] || (cnt === tc[p - 1] && k1 < tk1[p - 1]))) p--;
  for (let q = 9; q > p; q--) { tc[q] = tc[q - 1]; tk1[q] = tk1[q - 1]; tk2[q] = tk2[q - 1]; }
  tc[p] = cnt; tk1[p] = k1; tk2[p] = 0;
}

function decode(k1, k2) {
  let s = '';
  for (let p = 9; p >= 0; p--) {
    const d = Math.floor(k1 / POW[p]) % 32;
    if (d) s += String.fromCharCode(96 + d);
  }
  for (let p = 5; p >= 0; p--) {
    const d = Math.floor(k2 / POW[p]) % 32;
    if (d) s += String.fromCharCode(96 + d);
  }
  return s;
}

let out = [];
for (let j = 0; j < 10 && tc[j] > 0; j++) out.push([tc[j], decode(tk1[j], tk2[j])]);
if (longWords.size) {
  for (const [w, c] of longWords) out.push([c, w]);
  out.sort((a, b) => b[0] - a[0] || (a[1] < b[1] ? -1 : a[1] > b[1] ? 1 : 0));
  out = out.slice(0, 10);
}

const id = name.endsWith('.in') ? name.slice(0, -3) : name;
writeFileSync(outDir + '/' + id + '.out',
  out.map((x) => x[1] + ' ' + x[0]).join('\n') + (out.length ? '\n' : ''));
