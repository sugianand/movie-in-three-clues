import {hasDatabase} from './db';

/* How every /api request is served on Vercel, decided per request:

   - TURSO_DATABASE_URL is set: the real route handlers from app/api answer, on the Turso database.
   - Not set (before the Turso integration is connected, or if it is removed): every request is forwarded
     to the old Cloudflare backend, exactly as the site worked before. */

type Handler=(req:Request)=>Response|Promise<Response>;
export type Endpoint='game'|'daily'|'leaderboard'|'leaderboard/submit'|'leaderboard/register';

/** The Cloudflare Worker + D1 backend that served the API before it moved onto Vercel.
    LEGACY_BACKEND_URL overrides it (local tests point it at a stand-in server). */
export const legacyBackend=(process.env.LEGACY_BACKEND_URL||'https://movie-in-three-clues.sugianand89.chatgpt.site').replace(/\/+$/,'');
const maxBody=16384; // above every route's own limit (4096 game, 2048 daily, 1024 leaderboard)
const json=(data:unknown,status:number)=>Response.json(data,{status,headers:{'Cache-Control':'no-store'}});

/** The URL as the browser addressed it, so the routes' same-origin checks compare like with like behind Vercel's proxy. */
function publicUrl(req:Request){
 const url=new URL(req.url);
 const host=req.headers.get('x-forwarded-host')?.split(',')[0]?.trim();
 const proto=req.headers.get('x-forwarded-proto')?.split(',')[0]?.trim();
 if(host)url.host=host;
 if(proto==='https'||proto==='http')url.protocol=proto+':';
 return url;
}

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

/** /api/game. */
export async function serveGame(req:Request,_endpoint:Endpoint,handle:Handler){
 if(!hasDatabase())return forwardLegacy(req,'game');
 const body=await readBody(req);if(body instanceof Response)return body;
 return handle(local(req,body));
}

/** /api/daily. */
export async function serveDaily(req:Request,_endpoint:Endpoint,handle:Handler){
 if(!hasDatabase())return forwardLegacy(req,'daily');
 const body=await readBody(req);if(body instanceof Response)return body;
 return handle(local(req,body));
}

/** /api/leaderboard, /api/leaderboard/submit, /api/leaderboard/register. The old backend never had leaderboards. */
export async function serveLeaderboard(req:Request,endpoint:Endpoint,handle:Handler){
 if(!hasDatabase())return forwardLegacy(req,endpoint);
 if(req.method==='GET')return handle(local(req));
 const body=await readBody(req);if(body instanceof Response)return body;
 return handle(local(req,body));
}
