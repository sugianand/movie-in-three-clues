import {cpSync, existsSync, mkdirSync, rmSync, writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
const root = fileURLToPath(new URL('../', import.meta.url));
if (!existsSync(root + 'public/movie-poster-wall.png')) {
  throw new Error('Missing cinema backdrop: commit public/movie-poster-wall.png before deploying.');
}
for (const name of ['app', 'components', 'hooks', 'lib', 'data', 'public']) {
  rmSync(new URL(name, import.meta.url), {recursive:true, force:true});
  cpSync(root + name, new URL(name, import.meta.url), {recursive:true});
}
rmSync(new URL('app/api', import.meta.url), {recursive:true, force:true});
for (const endpoint of ['game', 'daily']) {
  mkdirSync(new URL(`app/api/${endpoint}`, import.meta.url), {recursive:true});
  writeFileSync(new URL(`app/api/${endpoint}/route.ts`, import.meta.url), `import {forwardGameRequest} from '@/lib/vercel-backend';\nexport const dynamic='force-dynamic';\nexport function POST(req:Request){return forwardGameRequest(req,'${endpoint}');}\n`);
}
// Leaderboards: one GET (board lookups) and two POSTs. If the backend has not been redeployed yet it answers 404
// and the browser hides the leaderboard UI, so these are safe to ship before the Worker.
mkdirSync(new URL('app/api/leaderboard/submit', import.meta.url), {recursive:true});
mkdirSync(new URL('app/api/leaderboard/register', import.meta.url), {recursive:true});
writeFileSync(new URL('app/api/leaderboard/route.ts', import.meta.url), `import {forwardGameRequest} from '@/lib/vercel-backend';\nexport const dynamic='force-dynamic';\nexport function GET(req:Request){return forwardGameRequest(req,'leaderboard');}\n`);
for (const action of ['submit', 'register']) {
  writeFileSync(new URL(`app/api/leaderboard/${action}/route.ts`, import.meta.url), `import {forwardGameRequest} from '@/lib/vercel-backend';\nexport const dynamic='force-dynamic';\nexport function POST(req:Request){return forwardGameRequest(req,'leaderboard/${action}');}\n`);
}
writeFileSync(new URL('lib/vercel-backend.ts', import.meta.url), `
const backend = 'https://movie-in-three-clues.sugianand89.chatgpt.site';
export async function forwardGameRequest(req: Request, endpoint: string) {
  const origin = req.headers.get('origin');
  const host = req.headers.get('x-forwarded-host') || req.headers.get('host');
  if (origin && new URL(origin).host !== host) return Response.json({error:'Request origin not allowed.'},{status:403});
  const get = req.method === 'GET';
  const body = get ? undefined : await req.text();
  if (body !== undefined && body.length > 4096) return Response.json({error:'Request too large.'},{status:413});
  // Only the known query keys travel upstream, each bounded in length.
  const query = new URLSearchParams();
  if (get) for (const key of ['board', 'period', 'playerId']) { const v = new URL(req.url).searchParams.get(key); if (v) query.set(key, v.slice(0, 64)); }
  try {
    const response = await fetch(backend + '/api/' + endpoint + (query.size ? '?' + query : ''), {
      method:get ? 'GET' : 'POST', headers:get ? {} : {'Content-Type':'application/json','Origin':backend},
      body, cache:'no-store', signal:AbortSignal.timeout(15000), redirect:'error'
    });
    const text = await response.text();
    const headers: Record<string,string> = {'Content-Type':'application/json','Cache-Control':'no-store'};
    const retry = response.headers.get('retry-after'); if (retry) headers['Retry-After'] = retry;
    return new Response(text.slice(0, 200000), {status:response.status, headers});
  } catch {
    return Response.json({error:'The game is temporarily unavailable. Please try again.'},{status:503});
  }
}
`);
