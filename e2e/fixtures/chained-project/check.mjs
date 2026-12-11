/**
 * The verification of the project the chained work of plan 34 runs on (B-37), `node check.mjs` or
 * `npm test`: it answers in well under a second.
 *
 * It fails only once `routes.txt` exists and `answer.txt` does not hold `42` — the first batch
 * passes, the second fails until a fix writes `42`. Each failure says how many times it failed, so
 * no two are the same (the run would call the second "no progress"), and carries the tag of the
 * diagnosis recording: the diagnosis is the only session whose prompt holds the output of the
 * verification before anything else (plan 34, D-92).
 */

import fs from 'node:fs';
import process from 'node:process';

const read = (file) => (fs.existsSync(file) ? fs.readFileSync(file, 'utf8').trim() : '');
const say = (line) => process.stdout.write(`${line}\n`);

if (!fs.existsSync('routes.txt') || read('answer.txt') === '42') {
  say(' Tests  1 passed (1)');
  process.exit(0);
}

const attempts = Number(read('.attempts') || '0') + 1;
fs.writeFileSync('.attempts', String(attempts));
say(
  ` FAIL  answer.test.js > answer.txt holds 42 [fixture:diagnosis-turn] attempt ${'I'.repeat(attempts)}`,
);
say(`AssertionError: expected '${read('answer.txt')}' to be '42'`);
say(' Tests  1 failed (1)');
process.exit(1);
