import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {bestIn,bestKeys,channelBests} from '../lib/channel-bests.ts';
import {channels} from '../lib/channels.ts';
import {dial,dialNow,screenFromSearch,screenName,screenQuery,tuneBootScript,tuneMs} from '../lib/screens.ts';

// Every channel's link opens that channel, and so do challenge links that carry a value.
for(const c of channels){assert.equal(screenFromSearch(c.query),c.id);assert.equal(screenQuery(c.id),c.query);assert.equal(screenName(c.id),c.name);}
for(const id of ['credits','packs'])assert.equal(screenFromSearch(screenQuery(id)),id);
assert.equal(screenFromSearch('?rewind=mixed.abcd12.900'),'rewind');
assert.equal(screenFromSearch('?daily=1&cap=1'),'daily');
for(const home of ['','?five=abc.900','?utm=play','?room=ABC123&daily=1'])assert.equal(screenFromSearch(home),null,home);

// The script that runs before the first paint agrees with the page about which links are games.
const covered=search=>{const document={documentElement:{dataset:{}}};new Function('location','document',tuneBootScript)({search},document);return document.documentElement.dataset.tune==='1';};
for(const s of [...channels.map(c=>c.query),'?credits=1','?packs=1','?claw=x.y.1','','?five=1','?room=ABC123','?room=ABC123&cap=1','?room=&cap=1'])assert.equal(covered(s),screenFromSearch(s)!==null,s);

// Nobody waits for a show they have seen, and reduced motion and links never wait.
assert.equal(tuneMs({calm:true,link:false,again:false}),0);assert.equal(tuneMs({calm:false,link:true,again:false}),0);
assert.ok(tuneMs({calm:false,link:false,again:true})<tuneMs({calm:false,link:false,again:false}));
assert.ok(tuneMs({calm:false,link:false,again:false})<=700);

// The remote
assert.deepEqual(dial('','0'),{typed:'0',to:null,done:false});
assert.deepEqual(dial('0','7'),{typed:'07',to:channels[6].id,done:true});
assert.equal(dial('1','9').to,channels[18].id);assert.equal(dialNow('9').to,channels[8].id);
for(const none of ['0','00','42','99',''])assert.equal(dialNow(none).to,null,none);

// Best scores come from each game's own save. The keys must match the ones the games write.
for(const [id,key] of bestKeys)assert.ok(['beat','warmer','star-hop','claw','doomscroll','directors-cut','box-office','left-on-read','redstring-save','scratch','jump-cut','cap','rewind','practice'].some(f=>readFileSync(new URL(`../lib/${f}.ts`,import.meta.url),'utf8').includes(`StorageKey='${key}'`)),`${id} reads ${key}`);
assert.equal(bestIn('claw','{"bests":{"mixed":900,"tv-still":1420}}'),1420);
assert.equal(bestIn('box','{"bests":{"mixed":{"score":8200,"nights":40}}}'),8200);
assert.equal(bestIn('practice','{"mixed":{"score":900,"streak":3,"solved":4},"blitz":{"tv":{"score":2100}},"peek":{"survival":{"tv":{"score":2600}}}}'),2600);
for(const broken of [null,'','{','null','[]','5','{"bests":7}','{"bests":{"mixed":-4,"tv":"900","x":null}}'])for(const id of ['claw','practice'])assert.equal(bestIn(id,broken),0);
assert.deepEqual(channelBests([]),{});
assert.deepEqual(channelBests(bestKeys.map(([id])=>id==='cap'?'{"bests":{"mixed":300}}':null)),{cap:300});

// The home page must not pull the movie bank, or any game, back into its first download.
const seen=new Set(),root=new URL('../',import.meta.url);
const open=path=>{for(const ext of ['','.ts','.tsx']){try{return [path+ext,readFileSync(new URL(path+ext,root),'utf8')];}catch{}}return null;};
(function walk(path){
 const file=open(path);if(!file||seen.has(file[0]))return;seen.add(file[0]);if(!/\.tsx?$/.test(file[0]))return;
 for(const m of file[1].matchAll(/^\s*(?:import|export)\s+(?!type\b)(?:[^;'"]*?from\s*)?['"]([^'"]+)['"]/gm)){
  if(m[1].startsWith('@/'))walk(m[1].slice(2));
  else if(m[1].startsWith('.'))walk(new URL(m[1],new URL(file[0],root)).pathname.slice(root.pathname.length));
 }
})('app/page.tsx');
assert.ok(seen.size>40);
assert.deepEqual([...seen].filter(f=>f.startsWith('data/')),[],'the home page loads movie data up front');
console.log('tune-in: ok');
