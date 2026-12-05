import {roomDb} from '@/db/rooms';
import {submitScore} from '@/lib/leaderboard-server';
import {failure,readJson,reply} from '@/lib/leaderboard-http';
export const dynamic='force-dynamic';
export async function POST(req:Request){
 try{return reply(await submitScore(roomDb(),await readJson(req),Date.now()));}catch(e){return failure(e);}
}
