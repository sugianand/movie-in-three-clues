import {d1FromLibsql,ensureSchema,type LibsqlLike} from '@/lib/libsql-d1';
import {migrations} from '@/db/migrations';

/* The game database on Vercel: Turso (libSQL, the SQLite dialect D1 speaks too), wrapped to look like the
   D1 binding the API routes were written for, so app/api runs unchanged. The "Turso Cloud" integration from the
   Vercel Marketplace sets TURSO_DATABASE_URL and TURSO_AUTH_TOKEN. Locally, TURSO_DATABASE_URL=file:/tmp/three-clues.db
   works with no token. db/migrations.ts is generated from drizzle/*.sql by prepare.mjs and applied on the first query
   of every cold start, so a new table never needs a manual migration step. */
export const databaseUrl=()=>process.env.TURSO_DATABASE_URL?.trim()??'';
export const hasDatabase=()=>databaseUrl()!=='';

let client:Promise<LibsqlLike>|undefined;
let schema:Promise<unknown>|undefined;

function connect(){
 return client??=(async()=>{
  const url=databaseUrl();
  if(!url)throw new Error('The game database binding is unavailable (TURSO_DATABASE_URL is not set).');
  const authToken=process.env.TURSO_AUTH_TOKEN?.trim()||undefined;
  // The web client is plain fetch with no native module, which suits a serverless function.
  // The Node client is loaded only for local file: databases.
  const {createClient}=url.startsWith('file:')?await import('@libsql/client'):await import('@libsql/client/web');
  return createClient({url,authToken}) as unknown as LibsqlLike;
 })().catch(e=>{client=undefined;throw e;});
}

function ready(){
 return schema??=connect().then(c=>ensureSchema(c,migrations)).catch(e=>{schema=undefined;throw e;});
}

const db=d1FromLibsql(connect,{ready});
/** Same name and shape as the Cloudflare db/rooms.ts, so the routes import it unchanged. */
export function roomDb(){return db;}
