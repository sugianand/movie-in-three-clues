import {LeaderboardError} from './leaderboard-server.ts';
/** Shared reply helpers for the three leaderboard route handlers. */
export const reply=(data:unknown,status=200,headers:Record<string,string>={})=>Response.json(data,{status,headers:{'Cache-Control':'no-store',...headers}});
export function failure(e:unknown){
 if(e instanceof LeaderboardError)return reply({error:e.message},e.status,e.retryAfter?{'Retry-After':String(e.retryAfter)}:{});
 console.error(e);
 // Missing binding, missing table (migration not applied) or any other infrastructure fault: report as unavailable.
 return reply({error:'Leaderboards are temporarily unavailable.'},503);
}
export async function readJson(req:Request,limit=1024){
 const origin=req.headers.get('origin');if(origin&&origin!==new URL(req.url).origin)throw new LeaderboardError(403,'Request origin not allowed.');
 if(Number(req.headers.get('content-length')||0)>limit)throw new LeaderboardError(413,'Request too large.');
 const raw=await req.text();if(raw.length>limit)throw new LeaderboardError(413,'Request too large.');
 let body:unknown;try{body=JSON.parse(raw);}catch{throw new LeaderboardError(400,'Invalid request.');}
 if(!body||typeof body!=='object'||Array.isArray(body))throw new LeaderboardError(400,'Invalid request.');
 return body as Record<string,unknown>;
}
