import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {buildPosterIndex,posterMap} from '../lib/poster-peek.ts';
import {xpForEvent} from '../lib/progression.ts';
import {sameFranchise} from '../lib/redstring.ts';
import {seededRng} from '../lib/rewind.ts';
import {agreeOn,bandFor,callRight,cleanName,dealTakes,fieldOf,guessScore,matchAt,matchPoints,matchesIn,newerPicks,nodesOf,outIn,packTake,parseTake,parseTkSave,pathOf,roundName,roundsIn,swapTake,takeKey,takeLink,tkBands,tkDareText,tkPools,tkSizes,tkUrl,tkVerdictText,topPoints,winnerOf,writeTkSave} from '../lib/takes.ts';
import {wmBank} from '../lib/warmer.ts';

const sources=JSON.parse(readFileSync(new URL('../public/posters/sources.json',import.meta.url)));
const map=posterMap(buildPosterIndex(sources),wmBank,wmBank.map((_,i)=>i)),pictured=id=>map.has(id);
const decode=link=>new URL(link).searchParams.get('take');

// Every pool fills every size with pictured titles, one per series, the same for the same seed.
for(const {value:pool} of tkPools)for(const size of tkSizes)for(let s=0;s<40;s++){
 const line=dealTakes(pool,size,`s${s}`,pictured);
 assert.equal(line.length,size,`${pool} ${size}`);assert.equal(new Set(line).size,size);assert.ok(line.every(pictured));assert.deepEqual(dealTakes(pool,size,`s${s}`,pictured),line);
 line.forEach((a,i)=>line.slice(i+1).forEach(b=>assert.ok(!sameFranchise(wmBank[a].title,wmBank[b].title))));
 const india=line.filter(i=>wmBank[i].region==='indian').length;
 if(pool==='mix')assert.equal(india,size/2);if(pool==='indian')assert.equal(india,size);
 if(pool==='new')assert.ok(line.every(i=>wmBank[i].year>=2015));if(pool==='old')assert.ok(line.every(i=>wmBank[i].year<2000));
 // A swap changes one seat and nothing else.
 const at=s%size,next=swapTake(line,at,pool,`w${s}`,[],pictured);
 assert.notEqual(next[at],line[at],pool);assert.ok(next.every((x,i)=>i===at||x===line[i]));assert.equal(new Set(next).size,size);
 if(pool==='mix')assert.equal(wmBank[next[at]].region==='indian',wmBank[line[at]].region==='indian');
 assert.notEqual(swapTake(line,at,pool,`w${s}`,[next[at]],pictured)[at],next[at]);
}

// Brackets of every size play out, draw, and survive their own link.
for(const size of tkSizes)for(let s=0;s<60;s++){
 const rng=seededRng(`b${size}${s}`),line=dealTakes('hits',size,`b${s}`,pictured),picks=[];
 for(let m;(m=matchAt(line,picks));){
  assert.equal(picks.length,size-size/2**m.round+m.nth);assert.equal(m.of,size/2**(m.round+1));assert.equal(winnerOf(line,picks),null);picks.push(rng()<.5);
 }
 assert.equal(picks.length,matchesIn(size));
 const win=winnerOf(line,picks),rows=fieldOf(line,picks);
 assert.deepEqual(rows.map(r=>r.length),Array.from({length:roundsIn(size)+1},(_,i)=>size/2**i));assert.equal(rows.at(-1)[0],win);
 assert.equal(pathOf(line,picks,win).length,roundsIn(size));assert.equal(outIn(line,picks,win),null);
 assert.ok(line.filter(id=>id!==win).every(id=>outIn(line,picks,id)!==null));
 const nodes=nodesOf(line,picks);assert.equal(nodes.length,size*2-1);assert.equal(nodes.filter(n=>n.side===0).length,1);assert.equal(nodes.filter(n=>n.out).length,size-1);
 assert.ok(nodes.every(n=>n.y>0&&n.y<1));assert.equal(nodes.filter(n=>n.side===-1).length,nodes.filter(n=>n.side===1).length);
 const back=parseTake(decode(takeLink({line,picks,name:'Zoë 2'})));assert.deepEqual(back,{line,picks,name:'Zoë 2'});
 assert.ok(takeLink({line,picks,name:''}).length<tkUrl.length+140);
 const {newer,of}=newerPicks(line,picks);assert.ok(newer<=of&&of<=picks.length);
 // A perfect call is worth everything, a wrong one nothing.
 const perfect=guessScore(line,picks,{crown:win,calls:picks});assert.deepEqual([perfect.points,perfect.percent,perfect.crown],[topPoints(size),100,true]);
 const none=guessScore(line,picks,{crown:line.find(i=>i!==win),calls:picks.map(p=>!p)});assert.deepEqual([none.points,none.hits,none.crown],[0,0,false]);
 assert.deepEqual(agreeOn(line,picks,picks),{same:size/2,of:size/2,crown:true});
}
const line=dealTakes('hits',8,'x',pictured),left=Array(7).fill(false);
assert.equal(winnerOf(line,left),line[0]);assert.deepEqual(pathOf(line,left,line[0]),[line[1],line[2],line[4]]);
assert.equal(outIn(line,left,line[4]),2);assert.equal(outIn(line,left.slice(0,4),line[4]),null);
assert.equal(matchAt(line,left.slice(0,2),5),null,'a match nobody has reached yet');assert.equal(matchAt(line,left,7),null);
assert.deepEqual(callRight([true,false],[true,true]),[true,false]);
for(const size of tkSizes)for(let r=0;r<roundsIn(size);r++)assert.equal(matchPoints(size,r)*size/2**(r+1),80);
assert.deepEqual([2,4,8,16,32].map(roundName),['The final','Semi-finals','Quarter-finals','Round of 16','Round of 32']);
assert.equal(bandFor(0),tkBands[0].name);assert.equal(bandFor(100),tkBands.at(-1).name);
// Guessing at random lands in the lower half of the bands.
{const rng=seededRng('coin'),big=dealTakes('hits',16,'c',pictured);let sum=0;for(let i=0;i<400;i++){const t=Array.from({length:15},()=>rng()<.5);sum+=guessScore(big,t,{crown:big[Math.floor(rng()*16)],calls:t.map(()=>rng()<.5)}).percent;}assert.ok(sum/400>35&&sum/400<50,String(sum/400));}

// Links nobody should trust
const good=packTake({line,picks:left,name:'Sam'}),[codes,bits]=good.split('.');
assert.ok(parseTake(good));
for(const junk of [null,'','1','x',codes,`${codes}.`,`${codes}.zzzzzzz`,`${codes.slice(4)}.1`,`zzzz${codes.slice(4)}.${bits}`,`${codes.slice(0,4)}${codes.slice(0,4)}${codes.slice(8)}.1`,'a'.repeat(900)])assert.equal(parseTake(junk),null,String(junk));
assert.equal(parseTake(`${codes}.${bits}.%E0%A4%A`)?.line.length,8,'a broken name does not break the bracket');
assert.equal(cleanName('  <b>Sam</b>  http://x.y '),'bSamb httpxy');assert.equal(cleanName('a'.repeat(50)).length,14);assert.equal(cleanName(4),'');assert.equal(cleanName('शाहरुख'),'शाहरुख');
assert.notEqual(takeKey(line),takeKey([...line].reverse()));

// Saves
const save={...parseTkSave(null),pool:'mix',size:32,gut:true,name:'Sam',open:{line,picks:[true,false]},last:{line,picks:left,name:'Sam'}};
assert.deepEqual(parseTkSave(writeTkSave(save)),save);
for(const bad of ['','{','null','[]','7','{"pool":"x","size":9,"open":{"line":5},"last":4}',`{"open":{"line":"${codes}","picks":"1111111"}}`]){const s=parseTkSave(bad);assert.deepEqual([s.pool,s.size,s.open,s.last],['hits',16,null,null]);}

// Sharing never gives the bracket away.
for(const text of [tkDareText(save.last),tkVerdictText(line,left,{crown:line[0],calls:left.map((_,i)=>i%2===0)},'Sam')])for(const id of line)assert.ok(!text.includes(wmBank[id].title));
assert.match(tkVerdictText(line,left,{crown:line[0],calls:left},''),/I know you 100%[^]*🟩🟩🟩🟩\n🟩🟩\n🟩\n👑/);

const xp=o=>xpForEvent({kind:'take',id:'take:me:x',at:1,picks:15,hits:0,...o});
assert.ok(xp({picks:31})>xp({})&&xp({hits:12})>xp({})&&xp({picks:9999,hits:9999})<=60);
console.log('takes: ok');
