# Fastest Top-10 Word Frequency Sprint in Node

[![make.fun · u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636](https://make.fun/badge/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636.svg)](https://make.fun/bounty/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636?utm_source=github&utm_medium=readme&utm_campaign=u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636)
[![rank](https://make.fun/badge/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636/nindafahila/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636/rank.svg)](https://make.fun/bounty/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636)
[![reward](https://make.fun/badge/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636/nindafahila/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636/reward.svg)](https://make.fun/bounty/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636?utm_source=github&utm_medium=readme&utm_campaign=u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636)

Entry for the make.fun bounty
`u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636`.

`main.ts` (plain JavaScript, Node 22 standard library only) reads the single
`/input/<id>.in` file of lowercase ASCII words separated by whitespace and
writes the 10 most frequent words to `/output/<id>.out`, one per line as
`<word> <count>`, sorted by count descending then word lexicographically
ascending. Fewer than 10 distinct words: all of them are written.

## Approach

Least CPU wins, so the program avoids per-word string allocation and regex:

- One byte scan over the raw `Buffer`.
- Each word is packed exactly into numbers, 5 bits per letter with a
  sentinel leading 1: the first 10 letters in one exact integer (< 2^51),
  letters 11-16 in a second integer normalised so numeric order matches
  lexicographic order. Words over 16 letters fall back to a `Map`.
- Words of up to 3 letters count in a direct-indexed `Int32Array`; longer
  words count in a custom open-addressing hash table over typed arrays
  (linear probing, sized from the input length, grows at 70% load).
- Top-10 selection is a single pass over distinct entries with an insertion
  list; packed keys are compared only on count ties, so tie-heavy inputs
  never materialise word strings. Only the winning words are decoded.

Verified against the kit's public examples (including the 1.37 MB practice
case) and synthetic cases mirroring the hidden-test shapes described in the
kit rules (88k mostly-singleton distinct words, 38k words tied at count 3,
430k words over 7 distinct short words, heavy-head distributions, long
words). Locally the counting core runs in roughly 8-13 ms per ~1-2 MB case
on this machine (warm, median of 30), several times faster than a
`Map`-of-strings or packed-code `Map` baseline measured the same way.
