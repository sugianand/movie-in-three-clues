import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {findTitles} from '../lib/title-search.ts';
import {movies} from '../lib/movie-bank.ts';
const catalog=JSON.parse(readFileSync(new URL('../data/movie-titles.json',import.meta.url),'utf8'));
test('suggestions contain exactly the full movie bank metadata and no clues',()=>{
 assert.deepEqual(catalog,movies.map(({title,year,aliases})=>({title,year,aliases})));
 assert.ok(catalog.every(row=>Object.keys(row).sort().join(',')==='aliases,title,year'));
});
test('short input gives no suggestions, aliases and punctuation work',()=>{
 assert.deepEqual(findTitles(catalog,'a'),[]);
 assert.ok(findTitles(catalog,'dark knight').some(row=>row.title==='The Dark Knight'));
 assert.ok(findTitles(catalog,'baahubali').length);
 assert.ok(findTitles(catalog,'Baahu-bali').length);
 assert.ok(findTitles(catalog,'the').length<=6);
 assert.deepEqual(findTitles(catalog,'no such movie xyz'),[]);
});
test('prefix matches rank ahead of substring matches',()=>{
 const rows=[{title:'The Arrival',year:2000,aliases:[]},{title:'Arrival',year:2016,aliases:[]}];
 assert.equal(findTitles(rows,'arrival')[0].title,'Arrival');
});
test('typos, later words, years and short titles rank sensibly',()=>{
 assert.equal(findTitles(catalog,'godfater')[0]?.title,'The Godfather','a one-letter slip still finds it');
 assert.equal(findTitles(catalog,'intersteller')[0]?.title,'Interstellar');
 assert.equal(findTitles(catalog,'dark knight')[0].title,'The Dark Knight','"the" is optional and the shortest fit comes first');
 const indi=findTitles(catalog,'indi').map(row=>row.title);
 assert.ok(indi.indexOf('Chak De! India')<0||indi.indexOf('Chak De! India')<(indi.indexOf('Finding Nemo')<0?99:indi.indexOf('Finding Nemo')),'a word that starts with it beats letters across words');
 const titanic=findTitles(catalog,'titanic 1997');
 assert.equal(titanic[0]?.title,'Titanic');assert.equal(titanic[0]?.year,1997);
 const rows=[{title:'Up',year:2009,aliases:[]},{title:'Upgrade',year:2018,aliases:[]},{title:'Pop Up',year:2001,aliases:[]}];
 assert.deepEqual(findTitles(rows,'up').map(row=>row.title),['Up','Upgrade','Pop Up']);
});
