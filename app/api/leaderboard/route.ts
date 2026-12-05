import {roomDb} from '@/db/rooms';
import {readBoard} from '@/lib/leaderboard-server';
import {failure,reply} from '@/lib/leaderboard-http';
export const dynamic='force-dynamic';
export async function GET(req:Request){
 try{
  const q=new URL(req.url).searchParams;
  return reply(await readBoard(roomDb(),{board:q.get('board'),period:q.get('period'),playerId:q.get('playerId')},Date.now()));
 }catch(e){return failure(e);}
}
