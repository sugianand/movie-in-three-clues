import assert from 'node:assert/strict';
import {dailyTiles,dailyVerdict} from '../lib/daily-result.ts';
assert.deepEqual([300,200,100,0].map(dailyVerdict),['FIRST-CLUE LEGEND','SOLVED ON CLUE TWO','SAVED BY THE LAST CLUE','THE FINAL REVEAL']);
assert.deepEqual(dailyTiles(['miss','hit']).map(t=>t.mark),['miss','hit','unused']);
assert.deepEqual(dailyTiles(['skip','miss','skip']).map(t=>t.label),['Skipped','Missed','Skipped']);
console.log('PASS: daily result verdicts and clue tiles.');
