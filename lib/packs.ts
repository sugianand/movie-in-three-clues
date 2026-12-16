// Poster Packs: XP turns into foil packs, packs turn into collectible poster cards with four finishes.
// Pure rules only (no DOM, no clock). The caller passes the random source, the day and the XP total.
import {movies,type Movie} from './movie-bank.ts';
import {buildPosterIndex,posterMap,type PosterSources} from './poster-peek.ts';
import {directorsOf,rsBank} from './redstring.ts';
import {pkXp} from './packs-earned.ts';

export const pkStorageKey='three-clues-packs-v1';
export const pkUrl='https://movie-in-three-clues.vercel.app/?packs=1';
export const pkSize=5;
export {packsEarned,pkXp} from './packs-earned.ts';
/** A first visit gets two packs, plus up to ten for XP earned before packs existed. */
export const pkWelcome=2,pkBacklog=10;
export const pkStubsPerPack=10,pkSetReward=2;
/** After this many packs in a row with nothing above Neon, the next one always has a Holo or Gold. */
export const pkDryLimit=5;

/* ---------- Finishes ---------- */
export const pkFinishes=[
 {id:'matte',name:'Matte',stubs:1},
 {id:'neon',name:'Neon',stubs:2},
 {id:'holo',name:'Holo',stubs:5},
 {id:'gold',name:'Gold',stubs:10},
] as const;
export type PkFinish=0|1|2|3;
/** Chances in percent, shown to the player as they are. The last card is always Neon or better. */
export const pkOdds={card:[68,22,8,2],last:[0,75,21,4],due:[0,0,88,12]} as const;
export function rollFinish(odds:readonly number[],roll:number):PkFinish{
 let left=Math.min(.999999,Math.max(0,roll))*100;
 for(let i=0;i<odds.length;i++){if(left<odds[i])return i as PkFinish;left-=odds[i];}
 return (odds.length-1) as PkFinish;
}

/* ---------- Cards and sets ---------- */
export type PkCard={slug:string;title:string;year:number;language:string;region:Movie['region'];clue:string;cast:readonly string[];director:string};
export type PkSet={id:string;name:string;role:'cast'|'director';slugs:string[]};
export type PkCatalog={cards:Map<string,PkCard>;slugs:string[];sets:PkSet[]};
/** Who gets a set. Members come from the checked-in credits plus the short list below. The first one is the default chase. */
const setPeople:readonly [string,PkSet['role']][]=[
 ['Christopher Nolan','director'],['S. S. Rajamouli','director'],['Quentin Tarantino','director'],['Emma Stone','cast'],['Keanu Reeves','cast'],['Shankar','director'],
 ['Aamir Khan','cast'],['Scarlett Johansson','cast'],['Ryan Gosling','cast'],['Lokesh Kanagaraj','director'],['Peter Jackson','director'],['Jennifer Lawrence','cast'],
 ['Robin Williams','cast'],['Rajinikanth','cast'],['Denzel Washington','cast'],['Emma Watson','cast'],['Edgar Wright','director'],['Daniel Craig','cast'],
 ['Guillermo del Toro','director'],['Anne Hathaway','cast'],['Jack Black','cast'],['Amitabh Bachchan','cast'],['Morgan Freeman','cast'],['Adam Sandler','cast'],
 ['Sandra Bullock','cast'],['Tim Burton','director'],['Shah Rukh Khan','cast'],['Steven Spielberg','director'],
];
/** The hand-written titles carry no credits in the snapshot, so a set would miss its most famous films. These fill the gap, for set people only. */
const extraCredits:Readonly<Record<string,readonly string[]>>={
 'Christopher Nolan':['The Dark Knight','Inception','Interstellar','Oppenheimer'],
 'S. S. Rajamouli':['Simhadri','Chatrapathi','Magadheera','Eega','Baahubali: The Beginning','Baahubali 2: The Conclusion','RRR'],
 'Quentin Tarantino':['Pulp Fiction'],'Emma Stone':['La La Land'],'Keanu Reeves':['The Matrix','John Wick'],
 'Shankar':['Jeans','Mudhalvan','Boys','Anniyan','Enthiran','I','2.0'],
 'Aamir Khan':['Lagaan','Dil Chahta Hai','Taare Zameen Par','3 Idiots','PK','Dangal'],
 'Scarlett Johansson':['Avengers: Infinity War','Avengers: Endgame'],'Ryan Gosling':['La La Land','Barbie'],
 'Lokesh Kanagaraj':['Kaithi','Master','Vikram','Leo'],'Peter Jackson':['The Lord of the Rings: The Fellowship of the Ring'],'Jennifer Lawrence':['The Hunger Games'],
 'Robin Williams':['Aladdin'],'Rajinikanth':['Baasha','Enthiran','2.0','Jailer'],
 'Emma Watson':['Harry Potter and the Sorcerer’s Stone','Harry Potter and the Deathly Hallows – Part 2'],'Daniel Craig':['Knives Out'],
 'Anne Hathaway':['Interstellar'],'Jack Black':['Kung Fu Panda'],'Amitabh Bachchan':['Sholay','Kalki 2898 AD'],'Morgan Freeman':['The Shawshank Redemption'],
 'Shah Rukh Khan':['Dilwale Dulhania Le Jayenge','Swades','Chak De! India','Om Shanti Om','My Name Is Khan','Chennai Express'],
 'Steven Spielberg':['Jaws','E.T. the Extra-Terrestrial','Jurassic Park'],
};
const slugify=(s:string)=>s.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
export function buildPkCatalog(sources:PosterSources):PkCatalog{
 const credits=new Map(rsBank.map(t=>[`${t.title}|${t.year}`,t])),extra=(name:string,c:PkCard)=>!c.director&&!!extraCredits[name]?.includes(c.title),cards=new Map<string,PkCard>();
 for(const [i,slug] of posterMap(buildPosterIndex(sources),movies,movies.keys())){
  if(cards.has(slug))continue;
  const m=movies[i],c=credits.get(`${m.title}|${m.year}`);
  cards.set(slug,{slug,title:m.title,year:m.year,language:m.language,region:m.region,clue:m.clues[0],cast:c?.cast??[],director:c?.director??''});
 }
 const sets=setPeople.map(([name,role]):PkSet=>({id:slugify(name),name,role,slugs:[...cards.values()].filter(c=>extra(name,c)||(role==='cast'?c.cast.includes(name):directorsOf(c).includes(name))).sort((a,b)=>a.year-b.year).map(c=>c.slug)})).filter(s=>s.slugs.length>=3);
 return {cards,slugs:[...cards.keys()],sets};
}

/* ---------- Save ---------- */
/** `pack` is the pack it first came from. Older saves have none, so those cards count as the oldest. */
export type PkOwned={finish:PkFinish;count:number;pack?:number};
export type PkSave={
 packs:number;          // ready to rip
 claimed:number|null;   // XP packs already handed over; null before the first visit
 day:string;            // last day the free pack was handed over
 opened:number;dry:number;stubs:number;
 cards:Record<string,PkOwned>; // read in order with newestCards: objects always list names like "300" first
 chase:string|null;     // set id, or null for the first unfinished one
 done:string[];         // completed sets that have paid out
};
export const emptyPkSave=():PkSave=>({packs:0,claimed:null,day:'',opened:0,dry:0,stubs:0,cards:{},chase:null,done:[]});
const whole=(v:unknown,max=1e6)=>typeof v==='number'&&Number.isFinite(v)&&v>0?Math.min(max,Math.floor(v)):0;
const slugOk=(s:unknown):s is string=>typeof s==='string'&&/^[a-z0-9-]{1,120}$/.test(s)&&s!=='constructor';
export function parsePkSave(raw:string|null|undefined):PkSave{
 try{
  const d=JSON.parse(raw||'null') as Record<string,unknown>|null;
  if(!d||typeof d!=='object'||Array.isArray(d))return emptyPkSave();
  const cards:Record<string,PkOwned>={};
  if(d.cards&&typeof d.cards==='object')for(const [slug,v] of Object.entries(d.cards as Record<string,{finish?:unknown;count?:unknown;pack?:unknown}|null>))
   if(slugOk(slug)&&v&&typeof v==='object'){const pack=whole(v.pack);cards[slug]={finish:whole(v.finish,3) as PkFinish,count:Math.max(1,whole(v.count,9999)),...(pack?{pack}:{})};}
  return {packs:whole(d.packs,9999),claimed:typeof d.claimed==='number'?whole(d.claimed):null,day:typeof d.day==='string'&&/^\d{4}-\d\d-\d\d$/.test(d.day)?d.day:'',
   opened:whole(d.opened),dry:whole(d.dry,999),stubs:whole(d.stubs,pkStubsPerPack-1),cards,chase:slugOk(d.chase)?d.chase:null,done:Array.isArray(d.done)?[...new Set(d.done.filter(slugOk))]:[]};
 }catch{return emptyPkSave();}
}

/** Hands over what is due: packs for new XP and one free pack a day. Same input, same output, so it is safe to call on every render. */
export function syncPacks(save:PkSave,xp:number,day:string):PkSave{
 const earned=Math.floor(whole(xp,1e9)/pkXp),first=save.claimed===null;
 const fromXp=first?pkWelcome+Math.min(pkBacklog,earned):Math.max(0,earned-(save.claimed??0)),free=!first&&day>save.day?1:0;
 if(!first&&!fromXp&&!free&&earned===save.claimed)return save;
 return {...save,packs:save.packs+fromXp+free,claimed:earned,day:first||free?day:save.day};
}
export const xpToNextPack=(xp:number)=>pkXp-whole(xp,1e9)%pkXp;

/* ---------- Ripping ---------- */
export type PkPull={slug:string;finish:PkFinish;status:'new'|'upgrade'|'double';stubs:number};
export type PkRip={save:PkSave;pulls:PkPull[];sets:string[];stubPacks:number};
/** The set every pack works on: your pick while it has gaps, then the first unfinished one. */
export function chasedSet(save:Pick<PkSave,'chase'|'cards'>,catalog:PkCatalog){
 const open=(s:PkSet)=>s.slugs.some(x=>!save.cards[x]),mine=catalog.sets.find(s=>s.id===save.chase);
 return mine&&open(mine)?mine:catalog.sets.find(open)??mine??catalog.sets[0];
}
export const setOwned=(save:Pick<PkSave,'cards'>,set:PkSet)=>set.slugs.filter(s=>save.cards[s]).length;

/**
 * Opens one pack: five different posters, weakest finish first. One of them is always a missing card from the set
 * you are chasing, until that set is full. Returns null when there is no pack to open.
 */
export function ripPack(save:PkSave,catalog:PkCatalog,rng:()=>number):PkRip|null{
 if(save.packs<1||catalog.slugs.length<pkSize)return null;
 const pick=<T,>(list:readonly T[])=>list[Math.min(list.length-1,Math.floor(rng()*list.length))];
 const chosen=new Set<string>(),missing=chasedSet(save,catalog)?.slugs.filter(s=>!save.cards[s])??[];
 if(missing.length)chosen.add(pick(missing));
 while(chosen.size<pkSize)chosen.add(pick(catalog.slugs));
 const due=save.dry>=pkDryLimit,finishes=Array.from({length:pkSize},(_,i)=>rollFinish(i<pkSize-1?pkOdds.card:due?pkOdds.due:pkOdds.last,rng()));
 // Deal the finishes at random, so the chased card is not always the plain one.
 const deck=[...chosen];for(let i=deck.length-1;i>0;i--){const j=Math.floor(rng()*(i+1));[deck[i],deck[j]]=[deck[j],deck[i]];}
 const cards={...save.cards};let stubs=save.stubs;
 const pulls=deck.map((slug,i)=>({slug,finish:finishes[i]})).sort((a,b)=>a.finish-b.finish).map(({slug,finish}):PkPull=>{
  const had=cards[slug];
  if(!had){cards[slug]={finish,count:1,pack:save.opened+1};return {slug,finish,status:'new',stubs:0};}
  const better=finish>had.finish,paid=pkFinishes[better?had.finish:finish].stubs;
  cards[slug]={...had,finish:better?finish:had.finish,count:had.count+1};stubs+=paid;
  return {slug,finish,status:better?'upgrade':'double',stubs:paid};
 });
 const stubPacks=Math.floor(stubs/pkStubsPerPack),sets=catalog.sets.filter(s=>!save.done.includes(s.id)&&s.slugs.every(x=>cards[x])).map(s=>s.id);
 return {pulls,sets,stubPacks,save:{...save,cards,stubs:stubs%pkStubsPerPack,packs:save.packs-1+stubPacks+sets.length*pkSetReward,opened:save.opened+1,
  dry:pulls.some(p=>p.finish>=2)?0:save.dry+1,done:[...save.done,...sets]}};
}

/** Newest pack first. */
export function newestCards(cards:PkSave['cards']):[string,PkOwned][]{
 return Object.entries(cards).map(([slug,c],i)=>({slug,c,i})).sort((a,b)=>(b.c.pack??0)-(a.c.pack??0)||b.i-a.i).map(({slug,c})=>[slug,c]);
}
/** Best finish first, newest first within a finish. */
export function bestCards(cards:PkSave['cards'],n:number){
 return newestCards(cards).map(([slug,c])=>({slug,finish:c.finish})).sort((a,b)=>b.finish-a.finish).slice(0,n);
}
export const pkPullLine=(p:Pick<PkPull,'status'|'stubs'>)=>p.status==='new'?'New':p.status==='upgrade'?`Upgraded, +${p.stubs} ${p.stubs===1?'stub':'stubs'}`:`Double, +${p.stubs} ${p.stubs===1?'stub':'stubs'}`;
export function pkShareText(pulls:readonly Pick<PkPull,'finish'|'slug'>[],titleOf:(slug:string)=>string){
 const best=pulls.reduce((a,b)=>b.finish>a.finish?b:a),marks=['⬛','🟦','🌈','🟨'];
 return `I pulled ${pkFinishes[best.finish].name} ${titleOf(best.slug)} in Three Clues ${pulls.map(p=>marks[p.finish]).join('')}\n${pkUrl}`;
}
