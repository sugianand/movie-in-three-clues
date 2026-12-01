import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {movies,activeMovieIds,matches} from '../lib/game.ts';
import {dailyBankEnd} from '../lib/movie-bank.ts';
import {poolIndices} from '../lib/practice.ts';
const pack=JSON.parse(readFileSync(new URL('../data/blockbuster-additions.json',import.meta.url),'utf8'));
const expansion=JSON.parse(readFileSync(new URL('../data/movie-expansion.json',import.meta.url),'utf8'));
const upgraded=expansion.filter(r=>r.clues).map(r=>movies.find(m=>m.title===r.title&&m.year===r.year));
assert.equal(pack.length,46);assert.equal(upgraded.length,11);
assert.deepEqual(movies.slice(dailyBankEnd).map(m=>m.title),pack.map(m=>m.title),'pack is appended at the very end');
const stop=new Set('the a an of and at all to in on part chapter no'.split(' '));
const words=s=>s.normalize('NFKD').replace(/[̀-ͯ]/g,'').toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
const active=new Set(activeMovieIds),practice=new Set([...poolIndices('indian','all'),...poolIndices('hollywood','all')]);
for(const m of [...pack,...upgraded]){
 const i=movies.findIndex(x=>x.title===m.title);
 assert(active.has(i)&&practice.has(i),`${m.title} is playable in multiplayer and practice`);
 assert.equal(m.clues.length,3);assert(m.clues.every(c=>c.length>20&&!c.includes('Title hint')));
 assert(['indian','hollywood'].includes(m.region));if(m.region==='hollywood')assert.equal(m.language,'English');
 const key=new Set([...words(m.title),...m.aliases.flatMap(words)].filter(w=>w.length>1&&!stop.has(w)&&!/^\d+$/.test(w)));
 for(const c of m.clues)for(const w of words(c))assert(!key.has(w),`${m.title}: clue reveals "${w}"`);
 assert(matches(m.title,m)&&m.aliases.every(a=>matches(a,m)));
}
console.log('PASS: 46 appended + 11 upgraded hand-written titles, 3 clues each, no title words, active in multiplayer and practice.');
