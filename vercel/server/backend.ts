import {hasDatabase,roomDb} from './db';
import {profileFromLegacyView} from '@/lib/daily-import';

/* How every /api request is served on Vercel, decided per request:

   - TURSO_DATABASE_URL is set: the real route handlers from app/api answer, on the Turso database.
     For a transition window, a room code that is not in Turso is passed to the old backend (its rooms live
     24 hours), and a Daily Premiere pass seen for the first time is imported from the old backend, so
     players keep their streaks.
   - Not set (before the Turso integration is connected, or if it is removed): every request is forwarded
     to the old Cloudflare backend, exactly as the site worked before. */

type Handler=(req:Request)=>Response|Promise<Response>;
export type Endpoint='game'|'daily'|'leaderboard'|'leaderboard/submit'|'leaderboard/register';

/** The Cloudflare Worker + D1 backend that served the API before it moved onto Vercel.
    LEGACY_BACKEND_URL overrides it (local tests point it at a stand-in server). */
export const legacyBackend=(process.env.LEGACY_BACKEND_URL||'https://movie-in-three-clues.sugianand89.chatgpt.site').replace(/\/+$/,'');
/** After this date the old backend is never contacted again. Set LEGACY_BACKEND=off to stop sooner. */
export const legacyUntil=Date.parse('2027-03-01T00:00:00Z');
export const legacyActive=(now=Date.now())=>now<legacyUntil&&process.env.LEGACY_BACKEND!=='off';
/** The game route's reply for a code it does not have (app/api/game/route.ts). */
export const roomMissing=/^Room not found or expired/;
const maxBody=16384; // above every route's own limit (4096 game, 2048 daily, 1024 leaderboard)
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const json=(data:unknown,status:number)=>Response.json(data,{status,headers:{'Cache-Control':'no-store'}});
const brief=(e:unknown)=>(e instanceof Error?e.message:String(e)).slice(0,200);

/** The URL as the browser addressed it, so the routes' same-origin checks compare like with like behind Vercel's proxy. */
function publicUrl(req:Request){
 const url=new URL(req.url);
 const host=req.headers.get('x-forwarded-host')?.split(',')[0]?.trim();
 const proto=req.headers.get('x-forwarded-proto')?.split(',')[0]?.trim();
 if(host)url.host=host;
 if(proto==='https'||proto==='http')url.protocol=proto+':';
 return url;
}
const originAllowed=(req:Request)=>{const origin=req.headers.get('origin');return !origin||origin===publicUrl(req).origin;};

async function readBody(req:Request):Promise<string|Response>{
 if(Number(req.headers.get('content-length')||0)>maxBody)return json({error:'Request too large.'},413);
 const body=await req.text();
 return body.length>maxBody?json({error:'Request too large.'},413):body;
}
function local(req:Request,body?:string){
 return new Request(publicUrl(req),{method:req.method,headers:req.headers,body:req.method==='GET'||req.method==='HEAD'?undefined:body,cache:'no-store'});
}

/** Forwards a request to the old backend (the behaviour before the move; also the fallback without Turso). */
export async function forwardLegacy(req:Request,endpoint:Endpoint,body?:string,timeoutMs=15000){
 const origin=req.headers.get('origin');
 const host=req.headers.get('x-forwarded-host')||req.headers.get('host');
 if(origin&&new URL(origin).host!==host)return json({error:'Request origin not allowed.'},403);
 const get=req.method==='GET';
 if(!get&&body===undefined){const read=await readBody(req);if(read instanceof Response)return read;body=read;}
 if(body!==undefined&&body.length>4096)return json({error:'Request too large.'},413);
 // Only the known query keys travel upstream, each bounded in length.
 const query=new URLSearchParams();
 if(get)for(const key of ['board','period','playerId']){const v=new URL(req.url).searchParams.get(key);if(v)query.set(key,v.slice(0,64));}
 try{
  const response=await fetch(legacyBackend+'/api/'+endpoint+(query.size?'?'+query:''),{
   method:get?'GET':'POST',headers:get?{}:{'Content-Type':'application/json','Origin':legacyBackend},
   body:get?undefined:body,cache:'no-store',signal:AbortSignal.timeout(timeoutMs),redirect:'error',
  });
  const text=await response.text();
  const headers:Record<string,string>={'Content-Type':'application/json','Cache-Control':'no-store'};
  const retry=response.headers.get('retry-after');if(retry)headers['Retry-After']=retry;
  return new Response(text.slice(0,200000),{status:response.status,headers});
 }catch{
  return json({error:'The game is temporarily unavailable. Please try again.'},503);
 }
}

async function errorOf(response:Response){
 try{const data=await response.clone().json() as {error?:unknown};return typeof data?.error==='string'?data.error:'';}catch{return '';}
}

/** /api/game. Rooms created before the move are still played on the old backend until they expire. */
export async function serveGame(req:Request,_endpoint:Endpoint,handle:Handler){
 if(!hasDatabase())return forwardLegacy(req,'game');
 const body=await readBody(req);if(body instanceof Response)return body;
 const response=await handle(local(req,body));
 if(response.status!==400||!legacyActive()||!roomMissing.test(await errorOf(response)))return response;
 const legacy=await forwardLegacy(req,'game',body,5000);
 // Only a definite answer about a room the old backend still has replaces ours.
 if(legacy.status>=500||(legacy.status===400&&roomMissing.test(await errorOf(legacy))))return response;
 return legacy;
}

/** Copies a Daily Premiere pass from the old backend the first time the new database sees it. */
export async function importLegacyDaily(body:string,fetcher:typeof fetch=fetch){
 let token:unknown;try{token=(JSON.parse(body) as {token?:unknown})?.token;}catch{return 'invalid';}
 if(typeof token!=='string'||!uuid.test(token))return 'invalid';
 const key='daily:'+token.toLowerCase(),db=roomDb();
 if(await db.prepare('SELECT 1 AS found FROM rooms WHERE code=?').bind(key).first())return 'known';
 const response=await fetcher(legacyBackend+'/api/daily',{method:'POST',headers:{'Content-Type':'application/json','Origin':legacyBackend},body:JSON.stringify({action:'state',token:token.toLowerCase()}),cache:'no-store',signal:AbortSignal.timeout(3000),redirect:'error'});
 if(!response.ok)return 'unavailable';
 const text=await response.text();if(text.length>200000)return 'unavailable';
 const now=Date.now(),imported=profileFromLegacyView(JSON.parse(text),now);
 if(!imported)return 'empty';
 const result=await db.prepare('INSERT OR IGNORE INTO rooms (code,state,version,created) VALUES (?,?,?,?)').bind(key,JSON.stringify(imported.profile),imported.version,now).run();
 return result.meta.changes?'imported':'known';
}

/** /api/daily. */
export async function serveDaily(req:Request,_endpoint:Endpoint,handle:Handler){
 if(!hasDatabase())return forwardLegacy(req,'daily');
 const body=await readBody(req);if(body instanceof Response)return body;
 if(legacyActive()&&originAllowed(req)){
  // Best effort: if the old backend is slow or gone, the player simply starts a fresh pass.
  try{await importLegacyDaily(body);}catch(e){console.warn('Daily import skipped:',brief(e));}
 }
 return handle(local(req,body));
}

/** /api/leaderboard, /api/leaderboard/submit, /api/leaderboard/register. The old backend never had leaderboards. */
export async function serveLeaderboard(req:Request,endpoint:Endpoint,handle:Handler){
 if(!hasDatabase())return forwardLegacy(req,endpoint);
 if(req.method==='GET')return handle(local(req));
 const body=await readBody(req);if(body instanceof Response)return body;
 return handle(local(req,body));
}
