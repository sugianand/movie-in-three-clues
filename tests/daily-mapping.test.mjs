import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {dailyMovie} from '../lib/daily.ts';
import {movies,dailyBankEnd} from '../lib/movie-bank.ts';
// Snapshot of dailyMovie() taken from main before the blockbuster pack was appended (2026-10-09 onward).
const snap=JSON.parse(readFileSync(new URL('./fixtures/daily-mapping-main.json',import.meta.url),'utf8'));
assert.equal(snap.titles.length,800);
const appended=new Set(movies.slice(dailyBankEnd).map(m=>m.title));
assert(appended.size>0,'the blockbuster pack is appended after the daily bank');
for(let d=0;d<snap.days;d++){
 const date=new Date(Date.parse(snap.start+'T00:00:00Z')+d*86400000).toISOString().slice(0,10),pick=dailyMovie(date);
 assert.equal(pick.title,snap.titles[d],`Daily Premiere for ${date} changed`);
 assert(!appended.has(pick.title));
}
console.log('PASS: Daily Premiere mapping unchanged for 800 consecutive days; appended titles never become a premiere.');
