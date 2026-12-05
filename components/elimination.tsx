'use client';
import {useEffect,useRef} from 'react';
import {Skull,Users,Crown} from 'lucide-react';
import {launchConfetti} from '@/lib/confetti';
import {juice} from '@/lib/juice';
import type {EliminationView} from '@/lib/elimination-ui';

type G={status:string;round:number;roundStarted:number;elimination?:EliminationView|null;winners:string[];me:{id:string;out?:boolean;spectator:boolean};players:{id:string;name:string;score:number;out?:boolean;outRound?:number|null}[]};

/** "3 players left" strip shown above the standings. */
export function EliminationCount({game}:{game:G}){
 const e=game.elimination;if(!e)return null;
 const out=!!game.me.out;
 return <p className={`elim-count ${out?'is-out':''}`} role="status"><Users size={15}/><b>{e.alive}</b> {e.alive===1?'player':'players'} left{out?' · you are out':''}</p>;
}

/** Dramatic reveal card, shown after the answer when someone is knocked out (or when a tie spares everyone). */
export function EliminationReveal({game}:{game:G}){
 const last=game.elimination?.last;const fired=useRef('');
 const key=`${game.roundStarted}:${game.round}`;
 const meOut=!!last&&last.ids.includes(game.me.id);
 useEffect(()=>{if(last&&!last.none&&meOut&&fired.current!==key){fired.current=key;juice('wrong',{target:null,sound:false});}},[key,last,meOut]);
 if(!last)return null;
 if(last.none)return <section className="elim-card elim-spared" aria-label="Elimination result" role="status"><span className="elim-tag">NO ONE GOES HOME</span><strong>Everyone tied. All safe.</strong><small>{game.elimination!.alive} players left</small></section>;
 return <section className={`elim-card ${meOut?'is-you':''}`} aria-label="Eliminated this round" role="status">
  <span className="elim-tag"><Skull size={15}/>ELIMINATED</span>
  <div className="elim-names">{last.names.map(n=><strong key={n}>{n}</strong>)}</div>
  <small>{meOut?'You were lowest this round. Stay and watch the rest.':`Lowest score this round · ${game.elimination!.alive} ${game.elimination!.alive===1?'player':'players'} left`}</small>
 </section>;
}

/** Last one standing banner on the results screen. */
export function EliminationFinale({game}:{game:G}){
 const e=game.elimination;const fired=useRef(false);
 const sole=!!e&&e.alive===1;
 useEffect(()=>{if(game.status!=='finished'||fired.current)return;fired.current=true;if(sole)launchConfetti({big:true});},[game.status,sole]);
 if(!e||game.status!=='finished')return null;
 const order=[...game.players].filter(p=>p.out).sort((a,b)=>(b.outRound??0)-(a.outRound??0));
 return <section className="elim-finale" aria-label="Last one standing">
  <span className="elim-tag"><Crown size={15}/>{sole?'LAST ONE STANDING':'ROUND CAP REACHED'}</span>
  <strong>{game.winners.join(' & ')}</strong>
  {order.length>0&&<ol className="elim-order">{order.map(p=><li key={p.id}><span>R{(p.outRound??0)+1}</span>{p.name}</li>)}</ol>}
 </section>;
}
