// Runs the HTTP integration scripts against a running game (see `npm run local`).
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';

const root=fileURLToPath(new URL('../',import.meta.url));
const base=process.env.GAME_TEST_URL??'http://localhost:3000';
const deadline=Date.now()+Number(process.env.GAME_TEST_WAIT_MS??10_000);
for(;;){
 const ready=await fetch(base).then(response=>response.ok,()=>false);
 if(ready)break;
 if(Date.now()>deadline){console.error(`No game server answered at ${base}. Start one with "npm run local".`);process.exit(1);}
 await new Promise(resolve=>setTimeout(resolve,1000));
}
// `wrangler dev` can restart its worker shortly after startup and refuse the requests in flight.
// Every script creates its own rooms and passes, so rerunning one is safe. Only this message
// earns a rerun, at most twice and only once the server has settled: any other failure is a real one.
const restartMessage=/worker restarted mid-request/;
const maxReruns=2;
/** Waits for a few good answers in a row, because a rerun straight after a restart can be refused too. */
async function settled(){
 const limit=Date.now()+30_000;
 for(let good=0;good<6&&Date.now()<limit;){
  good=await fetch(base).then(response=>response.ok,()=>false)?good+1:0;
  await new Promise(resolve=>setTimeout(resolve,500));
 }
}
function runScript(script){
 const result=spawnSync(process.execPath,['--experimental-strip-types','--no-warnings',`tests/${script}.mjs`],{cwd:root,encoding:'utf8',timeout:180_000,env:{...process.env,GAME_TEST_URL:base}});
 const output=`${result.stdout??''}${result.stderr??''}`;
 process.stdout.write(output);
 return {ok:result.status===0,restarted:restartMessage.test(output)};
}
let failed=0;
for(const script of ['integration','daily-integration','double-down-integration']){
 let result=runScript(script);
 for(let rerun=0;rerun<maxReruns&&!result.ok&&result.restarted;rerun++){
  console.warn(`The dev server restarted during tests/${script}.mjs. Waiting for it to settle, then running the script again.`);
  await settled();result=runScript(script);
 }
 if(!result.ok){failed+=1;console.error(`FAIL tests/${script}.mjs`);}
}
process.exit(failed?1:0);
