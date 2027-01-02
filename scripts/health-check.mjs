#!/usr/bin/env node
// End-to-end health check of the live API. Plays a short real session and prints a pass/fail table.
//
//   BASE_URL=https://movie-in-three-clues.vercel.app node scripts/health-check.mjs
//
// Creates one private room, joins two players, changes settings, starts an Elimination round, makes one
// wrong guess, then has everyone leave so the room is deleted. Reads today's Daily with a fresh random pass
// and every leaderboard. Leaderboard writes are sent with deliberately invalid input and must be refused
// with a JSON 4xx: that proves the routes are live without ever writing a score or nickname to production.
// Exits 1 if any check fails. In GitHub Actions the table is also written to the job summary.
import {appendFileSync} from 'node:fs';
import {randomUUID} from 'node:crypto';

const base=(process.env.BASE_URL||process.argv[2]||'https://movie-in-three-clues.vercel.app').replace(/\/+$/,'');
const origin=new URL(base).origin;
const timeoutMs=Number(process.env.HEALTH_TIMEOUT_MS||15000);
const rows=[];
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));

async function request(method,path,body,headers={}){
 const started=performance.now();
 for(let attempt=0;;attempt++){
  try{
   const res=await fetch(base+path,{method,headers:{...(body?{'Content-Type':'application/json'}:{}),Origin:origin,...headers},body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(timeoutMs),redirect:'manual',cache:'no-store'});
   const text=await res.text();let data=null;try{data=JSON.parse(text);}catch{}
   return {status:res.status,data,text,ms:Math.round(performance.now()-started)};
  }catch(e){
   // One retry for a network blip; an HTTP status is never retried.
   if(attempt>=1)return {status:0,data:null,text:String(e?.message||e),ms:Math.round(performance.now()-started)};
   await sleep(1000);
  }
 }
}
/** Runs one check. `verify` returns true or a string describing what is wrong. */
async function check(name,method,path,body,expected,verify=()=>true,headers){
 const res=await request(method,path,body,headers);
 let problem=res.status===expected?verify(res.data,res):`expected ${expected}`;
 if(problem===true&&expected>=400&&!(res.data&&typeof res.data.error==='string'))problem='expected a JSON {error}';
 const ok=problem===true;
 const said=res.data?.error??(/^\s*</.test(res.text)?'an HTML page, not the API':res.text);
 const detail=ok?'':`${problem===false?'unexpected reply':problem}: ${String(said||'').slice(0,120)}`;
 rows.push({name,route:`${method} ${path.split('?')[0]}`,status:res.status,expected,ms:res.ms,ok,detail});
 return {...res,ok};
}

const players=[];
const game=(name,body,expected=200,verify)=>check(name,'POST','/api/game',body,expected,verify);
try{
 await check('Home page','GET','/',undefined,200,(_d,res)=>/<html/i.test(res.text)||'no HTML');
 const host=await game('Create room',{action:'create',name:'Health Host'},200,d=>/^[A-Z2-9]{6}$/.test(d?.code)&&typeof d?.token==='string'||'no code/token');
 if(host.ok){
  const code=host.data.code;players.push({code,token:host.data.token});
  for(const n of [2,3]){
   const joined=await game(`Join player ${n}`,{action:'join',code,name:`Health ${n}`},200,d=>typeof d?.token==='string'||'no token');
   if(joined.ok)players.push({code,token:joined.data.token});
  }
  const me=players[0];
  await game('Room state',{...me,action:'state'},200,d=>d?.players?.length===3||`players: ${d?.players?.length}`);
  await game('Settings: solo, 3 rounds',{...me,action:'settings',settings:{collection:'mixed',era:'all',mode:'individual',rounds:3}},200,d=>d?.settings?.rounds===3&&d?.settings?.mode==='individual'||'settings not saved');
  await game('Settings: elimination',{...me,action:'settings',settings:{collection:'mixed',era:'all',mode:'elimination'}},200,d=>d?.settings?.mode==='elimination'||'mode not saved');
  const start=await game('Start match',{...me,action:'start',countdown:true},200,d=>d?.status==='playing'&&typeof d?.roundStarted==='number'||`status ${d?.status}`);
  if(start.ok){
   const wait=Math.max(0,start.data.roundStarted-start.data.serverNow)+400;
   await sleep(wait);
   const live=await game('State after countdown',{...me,action:'state'},200,d=>d?.status==='playing'&&d?.clues?.length>=1||`status ${d?.status}`);
   if(live.ok)await game('Wrong guess',{...me,action:'guess',round:live.data.round,stage:live.data.stage,roundStarted:live.data.roundStarted,guess:'Not A Real Film Health Check'},200,d=>d?.me?.attempt===live.data.stage&&d?.me?.solved===false||'guess not recorded');
   await game('State after guess',{...me,action:'state'},200,d=>Array.isArray(d?.me?.guesses)&&d.me.guesses.length===1||'guess missing');
  }
  await check('Cross-origin request refused','POST','/api/game',{...me,action:'state'},403,()=>true,{Origin:'https://example.com'});
  for(const [i,p] of [...players].reverse().entries())await game(`Leave (player ${players.length-i})`,{...p,action:'leave'},200,d=>d?.left===true||'not left');
  if(players.length){const deleted=await game('Room deleted after everyone left',{...me,action:'state'},400,d=>/not found/i.test(d?.error||'')||'room still exists');if(deleted.ok)players.length=0;}
 }
 await check('Daily Premiere state','POST','/api/daily',{action:'state',token:randomUUID()},200,d=>/^\d{4}-\d{2}-\d{2}$/.test(d?.date)&&d?.clues?.length>=1||'no daily');
 for(const board of ['daily','blitz','survival','xp'])
  await check(`Leaderboard: ${board}`,'GET',`/api/leaderboard?board=${board}&period=current`,undefined,200,d=>d?.ok===true&&Array.isArray(d?.entries)||'not a board');
 await check('Leaderboard register (invalid, refused)','POST','/api/leaderboard/register',{playerId:'health-check',token:'x',nickname:''},400,d=>/invalid/i.test(d?.error||'')||'wrong error');
 await check('Leaderboard submit (invalid, refused)','POST','/api/leaderboard/submit',{board:'health-check'},400,d=>/Unknown leaderboard/i.test(d?.error||'')||'wrong error');
}finally{
 // Never leave a room behind, even after a failure.
 for(const p of players.reverse())await request('POST','/api/game',{...p,action:'leave'}).catch(()=>{});
}

const failed=rows.filter(r=>!r.ok);
const pad=(s,n)=>String(s).padEnd(n);
const w=Math.max(...rows.map(r=>r.name.length));
console.log(`\nThree Clues health check · ${base} · ${new Date().toISOString()}\n`);
console.log(`${pad('#',3)}${pad('Check',w+2)}${pad('Route',32)}${pad('Status',8)}${pad('Want',6)}${pad('ms',7)}Result`);
rows.forEach((r,i)=>console.log(`${pad(i+1,3)}${pad(r.name,w+2)}${pad(r.route,32)}${pad(r.status||'ERR',8)}${pad(r.expected,6)}${pad(r.ms,7)}${r.ok?'PASS':'FAIL '+r.detail}`));
console.log(`\n${rows.length-failed.length}/${rows.length} passed.`);
if(process.env.GITHUB_STEP_SUMMARY){
 const md=[`### Three Clues health check: ${failed.length?`❌ ${failed.length} failed`:'✅ all passed'}`,'',`Target: ${base}`,'','| # | Check | Route | Status | Expected | ms | Result |','|---|---|---|---|---|---|---|',...rows.map((r,i)=>`| ${i+1} | ${r.name} | \`${r.route}\` | ${r.status||'ERR'} | ${r.expected} | ${r.ms} | ${r.ok?'PASS':'FAIL '+r.detail.replace(/\|/g,'/')} |`)];
 appendFileSync(process.env.GITHUB_STEP_SUMMARY,md.join('\n')+'\n');
}
process.exit(failed.length?1:0);
