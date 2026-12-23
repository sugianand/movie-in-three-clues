// Keeps the Vercel API wiring (vercel/prepare.mjs, vercel/server/*) in step with app/api.
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';

const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const prepare=read('vercel/prepare.mjs'),backend=read('vercel/server/backend.ts');

// Every route in app/api is served on Vercel (prepare.mjs also refuses to build otherwise).
const routes=readdirSync(new URL('../app/api/',import.meta.url),{recursive:true}).map(String).filter(p=>/(^|\/)route\.tsx?$/.test(p)).map(p=>p.replace(/\/?route\.tsx?$/,'')).sort();
assert.ok(routes.length>=5);
for(const route of routes){
 assert.match(prepare,new RegExp(`\\['${route.replace('/','\\/')}', '(GET|POST)', 'serve(Game|Daily|Leaderboard)'\\]`),`vercel/prepare.mjs serves app/api/${route}`);
 const source=read(`app/api/${route}/route.ts`);
 const method=prepare.match(new RegExp(`\\['${route.replace('/','\\/')}', '(GET|POST)'`))[1];
 assert.match(source,new RegExp(`export async function ${method}\\(`),`app/api/${route} exports ${method}`);
 assert.match(source,/from '@\/db\/rooms'/,`app/api/${route} gets its database from @/db/rooms (replaced on Vercel)`);
}

// The cutover recognises the game route's "unknown room" reply.
const pattern=backend.match(/export const roomMissing=\/(.+)\/;/);
assert.ok(pattern,'roomMissing is defined');
const message=read('app/api/game/route.ts').match(/throw Error\('(Room not found[^']*)'\)/);
assert.ok(message,'the game route still has its room-not-found error');
assert.match(message[1],new RegExp(pattern[1]),'roomMissing matches the game route');

// The Turso client, the region and the generated folders.
assert.ok(JSON.parse(read('vercel/package.json')).dependencies['@libsql/client']);
assert.deepEqual(JSON.parse(read('vercel/vercel.json')).regions,['iad1']);
for(const dir of ['/vercel/api-handlers/','/vercel/db/'])assert.ok(read('.gitignore').split('\n').includes(dir),`${dir} is ignored`);
// Never a credential in the wiring.
for(const source of [prepare,backend,read('vercel/server/db.ts')])assert.doesNotMatch(source,/eyJ[A-Za-z0-9_-]{10,}|authToken\s*:\s*['"]/);
console.log('vercel backend wiring tests passed');
