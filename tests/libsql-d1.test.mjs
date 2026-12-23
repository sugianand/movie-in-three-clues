// The D1-shaped adapter over libSQL (lib/libsql-d1.ts) that lets the API routes run unchanged on Vercel + Turso.
// Uses the real @libsql/client from vercel/node_modules (installed by `npm ci --prefix vercel --workspaces=false`)
// on an in-memory database; falls back to a libSQL-shaped shim over node:sqlite when only the root deps are installed.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readdirSync,readFileSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import {d1FromLibsql,ensureSchema,migrationStatements,migrationsTable,redactSecrets,wrapDatabaseError} from '../lib/libsql-d1.ts';
import {registerPlayer,submitScore,readBoard} from '../lib/leaderboard-server.ts';

function shimClient(){
 const sql=new DatabaseSync(':memory:');
 const arg=v=>typeof v==='boolean'?(v?1:0):v;
 const run=({sql:text,args})=>{
  const st=sql.prepare(text),values=args.map(arg);
  if(/^\s*(SELECT|WITH|PRAGMA)\b|\bRETURNING\b/i.test(text)){
   const rows=st.all(...values),columns=rows.length?Object.keys(rows[0]):[];
   return {columns,rows:rows.map(r=>Object.assign(columns.map(c=>r[c]),r)),rowsAffected:0};
  }
  const r=st.run(...values);return {columns:[],rows:[],rowsAffected:Number(r.changes),lastInsertRowid:r.lastInsertRowid};
 };
 // Synchronous inside, so two batches can never interleave (libSQL runs each batch as one transaction).
 return {async execute(stmt){return run(stmt);},async batch(stmts){sql.exec('BEGIN');try{const out=stmts.map(run);sql.exec('COMMIT');return out;}catch(e){sql.exec('ROLLBACK');throw e;}}};
}
let createClient=null;
try{createClient=createRequire(new URL('../vercel/package.json',import.meta.url))('@libsql/client').createClient;}catch{}
const fresh=()=>createClient?createClient({url:':memory:'}):shimClient();
console.log(createClient?'libsql-d1: using the real @libsql/client':'libsql-d1: @libsql/client not installed in vercel/, using the node:sqlite shim');

const migrations=readdirSync(new URL('../drizzle/',import.meta.url)).filter(f=>f.endsWith('.sql')).sort().map(name=>({name,sql:readFileSync(new URL('../drizzle/'+name,import.meta.url),'utf8')}));
assert.ok(migrations.length>=2,'both drizzle migrations are found');

// ---- Migration statements are split and made idempotent ----
const split=migrationStatements('CREATE TABLE `a` (x int);\n--> statement-breakpoint\nCREATE UNIQUE INDEX `i` ON `a` (`x`);--> statement-breakpoint\nCREATE INDEX IF NOT EXISTS `j` ON `a` (`x`);');
assert.deepEqual(split,['CREATE TABLE IF NOT EXISTS `a` (x int)','CREATE UNIQUE INDEX IF NOT EXISTS `i` ON `a` (`x`)','CREATE INDEX IF NOT EXISTS `j` ON `a` (`x`)']);
for(const m of migrations)for(const s of migrationStatements(m.sql))assert.match(s,/^CREATE (TABLE|(UNIQUE )?INDEX) IF NOT EXISTS /,`${m.name}: ${s.slice(0,60)}`);

// ---- Schema bootstrap ----
{
 const client=fresh();
 assert.deepEqual(await ensureSchema(client,migrations,1),migrations.map(m=>m.name));
 assert.deepEqual(await ensureSchema(client,migrations,2),[],'a second cold start applies nothing');
 const tables=(await client.execute({sql:"SELECT name FROM sqlite_master WHERE type='table' ORDER BY name",args:[]})).rows.map(r=>r[0]);
 for(const t of ['rooms','leaderboard_entries','leaderboard_players',migrationsTable])assert.ok(tables.includes(t),t);
 // A database created by hand (or by an older bootstrap) without the record table still bootstraps cleanly.
 const other=fresh();
 for(const m of migrations)for(const s of migrationStatements(m.sql))await other.execute({sql:s,args:[]});
 assert.deepEqual(await ensureSchema(other,migrations),migrations.map(m=>m.name));
 // Concurrent cold starts on one database never fail.
 const shared=fresh();
 const results=await Promise.all([ensureSchema(shared,migrations),ensureSchema(shared,migrations),ensureSchema(shared,migrations)]);
 assert.ok(results.every(r=>Array.isArray(r)));
 assert.equal((await shared.execute({sql:`SELECT COUNT(*) AS n FROM ${migrationsTable}`,args:[]})).rows[0][0],migrations.length);
}

// ---- The D1 surface the routes use ----
const client=fresh();
let readyCalls=0;
const db=d1FromLibsql(client,{ready:async()=>{readyCalls++;await ensureSchema(client,migrations);}});
const session=db.withSession('first-primary');
assert.equal(typeof session.getBookmark,'function');
const insert=session.prepare('INSERT OR IGNORE INTO rooms (code,state,version,created) VALUES (?,?,0,?)');
assert.equal((await insert.bind('ABC234','{"a":1}',Date.now()).run()).meta.changes,1);
assert.equal((await insert.bind('ABC234','{"a":2}',Date.now()).run()).meta.changes,0,'INSERT OR IGNORE reports no change for an existing code');
assert.equal((await insert.bind('XYZ789','{"b":1}',5).run()).meta.changes,1,'bind() returns a new statement; the prepared one is reusable');
assert.ok(readyCalls>=3,'the bootstrap hook runs before queries');
const row=await session.prepare('SELECT state,version,created FROM rooms WHERE code=?').bind('ABC234').first();
assert.deepEqual(Object.keys(row),['state','version','created']);
assert.equal(row.state,'{"a":1}');assert.equal(row.version,0);assert.equal(typeof row.created,'number');
assert.equal(Object.getPrototypeOf(row),Object.prototype,'rows are plain objects, as on D1');
assert.equal(await session.prepare('SELECT state FROM rooms WHERE code=?').bind('NOPE22').first(),null);
assert.equal(await session.prepare('SELECT state FROM rooms WHERE code=?').bind('XYZ789').first('state'),'{"b":1}');
// Optimistic concurrency: the UPDATE ... WHERE version=? pattern every route relies on.
const update=session.prepare('UPDATE rooms SET state=?,version=? WHERE code=? AND version=?');
assert.equal((await update.bind('{"a":3}',1,'ABC234',0).run()).meta.changes,1);
assert.equal((await update.bind('{"a":4}',1,'ABC234',0).run()).meta.changes,0,'a stale version changes nothing');
assert.equal((await session.prepare('DELETE FROM rooms WHERE code=? AND version=?').bind('XYZ789',0).run()).meta.changes,1);
const all=await session.prepare('SELECT code,version FROM rooms ORDER BY code').all();
assert.equal(all.success,true);assert.deepEqual(all.results,[{code:'ABC234',version:1}]);
assert.deepEqual(await session.prepare('SELECT code,version FROM rooms').raw(),[['ABC234',1]]);
const count=await session.prepare('SELECT COUNT(*) AS n FROM rooms WHERE created>?').bind(0).first();
assert.equal(typeof count.n,'number','COUNT(*) comes back as a number, not a bigint');
// D1 rejects undefined bindings; so does the adapter, before touching the database.
assert.throws(()=>session.prepare('SELECT ?').bind(undefined),/D1_TYPE_ERROR/);
assert.throws(()=>session.prepare('SELECT ?').bind({}),/D1_TYPE_ERROR/);
// Errors keep the words the routes look for.
const dup=await session.prepare('INSERT INTO rooms (code,state,version,created) VALUES (?,?,0,?)').bind('ABC234','x',1).run().then(()=>null,e=>e);
assert.ok(dup instanceof Error);assert.match(dup.message,/^D1_ERROR/);assert.match(dup.message,/UNIQUE|constraint/i);
assert.match(dup.message,/D1|SQLITE|database|binding/i,'the routes classify it as an infrastructure error');
const syntax=await session.prepare('SELEC nonsense').first().then(()=>null,e=>e);assert.match(syntax.message,/^D1_ERROR/);
// batch() is one transaction.
const batch=await session.batch([session.prepare('INSERT INTO rooms (code,state,version,created) VALUES (?,?,0,?)').bind('BAT234','x',1),session.prepare('SELECT COUNT(*) AS n FROM rooms').bind()]);
assert.equal(batch[0].meta.changes,1);assert.equal(batch[1].results[0].n,2);
const failed=await session.batch([session.prepare('INSERT INTO rooms (code,state,version,created) VALUES (?,?,0,?)').bind('BAT567','x',1),session.prepare('INSERT INTO rooms (code,state,version,created) VALUES (?,?,0,?)').bind('BAT234','x',1)]).then(()=>null,e=>e);
assert.match(failed.message,/^D1_ERROR/);
assert.equal(await session.prepare('SELECT code FROM rooms WHERE code=?').bind('BAT567').first(),null,'a failed batch rolls back');

// ---- A failing connection or bootstrap is reported as D1_ERROR, never leaks a token, and is retried ----
{
 let attempts=0;
 const flaky=d1FromLibsql(()=>{attempts++;if(attempts===1)throw Object.assign(new Error('Server returned HTTP status 401 for https://db.example/?authToken=eyJhbGciOiJFZERTQSJ9.eyJpYXQiOjE3MDAwMDAwMDB9.c2lnbmF0dXJlLXZhbHVl'),{code:'SERVER_ERROR'});return client;});
 const e=await flaky.prepare('SELECT 1 AS one').first().then(()=>null,x=>x);
 assert.match(e.message,/^D1_ERROR \(libSQL SERVER_ERROR\)/);assert.doesNotMatch(e.message,/eyJ/);assert.match(e.message,/\[redacted\]/);
 assert.deepEqual(await flaky.prepare('SELECT 1 AS one').first(),{one:1},'the next request reconnects');
 let boots=0;
 const booting=d1FromLibsql(client,{ready:async()=>{boots++;if(boots===1)throw new Error('fetch failed');}});
 assert.match((await booting.prepare('SELECT 1').first().then(()=>null,x=>x)).message,/^D1_ERROR \(libSQL\): fetch failed/);
 assert.deepEqual(await booting.prepare('SELECT 1 AS one').first(),{one:1});
}
assert.equal(redactSecrets('Bearer abc.def-ghi token=123 ok'),'Bearer [redacted] token=[redacted] ok');
const wrapped=wrapDatabaseError(new Error('boom'));assert.equal(wrapped.message,'D1_ERROR (libSQL): boom');assert.equal(wrapDatabaseError(wrapped),wrapped);

// ---- The leaderboard server runs unchanged on the adapter ----
{
 const now=Date.UTC(2026,11,20,12);
 const uuid=n=>`00000000-0000-4000-8000-${String(n).padStart(12,'0')}`,secret=n=>String(n).padStart(2,'0').repeat(16);
 const raw=fresh();await ensureSchema(raw,migrations);const board=d1FromLibsql(raw);
 const alice=await registerPlayer(board,{playerId:uuid(1),token:secret(1),nickname:'Alice'},now,()=>0.5);
 assert.equal(alice.nickname,'Alice#5500');
 const nick=await registerPlayer(board,{playerId:uuid(2),token:secret(2),nickname:'Alice'},now,(()=>{let i=0;return ()=>i++===0?0.5:0.25;})());
 assert.equal(nick.nickname,'Alice#3250','a taken tag (UNIQUE violation through the adapter) is retried');
 const posted=await submitScore(board,{board:'blitz',playerId:uuid(1),token:secret(1),score:900,solved:5},now);
 assert.equal(posted.rank,1);assert.equal(posted.total,1);assert.equal(posted.improved,true);
 const read=await readBoard(board,{board:'blitz',period:'current',playerId:uuid(1)},now);
 assert.equal(read.entries.length,1);assert.equal(read.entries[0].nickname,'Alice#5500');assert.equal(read.you.rank,1);
}
console.log('libsql-d1 tests passed');
