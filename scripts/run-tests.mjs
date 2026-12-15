// Runs every unit test file in its own process and reports all failures at the end.
import {spawn} from 'node:child_process';
import {readdirSync} from 'node:fs';
import {availableParallelism} from 'node:os';
import {fileURLToPath} from 'node:url';

const root=fileURLToPath(new URL('../',import.meta.url));
const filter=process.argv[2]??'';
const files=readdirSync(new URL('../tests/',import.meta.url)).filter(name=>name.endsWith('.test.mjs')&&name.includes(filter)).sort();
if(!files.length){console.error(`No unit tests match "${filter}".`);process.exit(1);}

const failures=[];
const queue=[...files];
function runFile(file){
 return new Promise(resolve=>{
  const child=spawn(process.execPath,['--experimental-strip-types','--no-warnings',`tests/${file}`],{cwd:root,timeout:60_000});
  let output='';
  child.stdout.on('data',chunk=>{output+=chunk;});
  child.stderr.on('data',chunk=>{output+=chunk;});
  child.on('error',error=>{failures.push({file,output:String(error)});resolve();});
  child.on('close',(code,signal)=>{if(code!==0)failures.push({file,output:signal?`${output}\nStopped by ${signal} (60 s limit).`:output});resolve();});
 });
}
async function worker(){for(let file=queue.shift();file;file=queue.shift())await runFile(file);}
await Promise.all(Array.from({length:Math.min(availableParallelism(),files.length)},worker));

for(const {file,output} of failures)console.error(`\nFAIL tests/${file}\n${output.trim()}`);
console.log(`\n${files.length-failures.length} of ${files.length} unit test files passed.`);
process.exit(failures.length?1:0);
