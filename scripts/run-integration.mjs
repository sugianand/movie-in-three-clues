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
let failed=0;
for(const script of ['integration','daily-integration','double-down-integration']){
 const result=spawnSync(process.execPath,['--experimental-strip-types','--no-warnings',`tests/${script}.mjs`],{cwd:root,stdio:'inherit',timeout:180_000,env:{...process.env,GAME_TEST_URL:base}});
 if(result.status!==0){failed+=1;console.error(`FAIL tests/${script}.mjs`);}
}
process.exit(failed?1:0);
