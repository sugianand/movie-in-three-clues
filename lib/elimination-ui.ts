export type EliminationView={alive:number;out:{id:string;name:string;round:number}[];last:{round:number;ids:string[];names:string[];none:boolean}|null;history:{round:number;ids:string[]}[]};
type Row={id:string;name:string;score:number;out?:boolean};
/** Server advertises support through `features`; older backends never include it. */
export const supportsElimination=(g?:{features?:unknown}|null)=>Array.isArray(g?.features)&&(g!.features as unknown[]).includes('elimination');
export const isEliminationMatch=(g?:{matchMode?:string;elimination?:EliminationView|null}|null)=>!!g&&g.matchMode==='elimination'&&!!g.elimination;
/** Players on the bottom of the (visible) totals among those still alive. Nobody is flagged when everyone is level. */
export function dangerIds(players:Row[]):string[]{
 const alive=players.filter(p=>!p.out);if(alive.length<3)return [];
 const low=Math.min(...alive.map(p=>p.score));
 if(alive.every(p=>p.score===low))return [];
 return alive.filter(p=>p.score===low).map(p=>p.id);
}
export function elimStartBlock(g:{settings:{mode?:string};players:unknown[];spectators:unknown[]}):string{
 if(g.settings.mode!=='elimination')return '';
 const n=Math.min(8,g.players.length+g.spectators.length);
 return n<3?'Elimination needs at least 3 players.':'';
}
/** Elimination reports its round cap as `totalRounds`, but the match ends when one player is left. Results count the rounds played. */
export function withPlayedRounds<T extends {status:string;matchMode:string;totalRounds:number;recap:unknown[]}>(game:T):T{
 return game.status==='finished'&&game.matchMode==='elimination'&&game.recap.length>0?{...game,totalRounds:game.recap.length}:game;
}
