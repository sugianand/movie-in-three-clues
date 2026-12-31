import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const page=readFileSync(new URL('../app/page.tsx',import.meta.url),'utf8');
assert.match(page,/game\.settings\.format==='lightning'\|\|game\.stage===2\?'reveal':'next clue'/,'Lightning rounds announce the answer reveal instead of a nonexistent next clue');
assert.match(page,/Array\.from\(\{length:game\.settings\.format==='lightning'\?1:3\}/,'Lightning rounds render one clue card');
assert.match(page,/game\.settings\.format==='lightning'\?100:\(3-i\)\*100/,'Lightning clue card uses the 100-point value');
assert.match(page,/game\.settings\.format==='lightning'\?'⚡':`0\$\{i\+1\}`/,'Lightning clue card is visibly distinct');
console.log('PASS: Lightning rounds keep their single-clue, 100-point, reveal countdown presentation.');
