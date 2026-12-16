// End Credits: turns a player's own history into a short film and casts them in a role.
// Pure rules only (no DOM, no clock). Every number comes from the play diary and the progress totals on this device.
import {channelById} from './channels.ts';
import {gameIds,type Diary,type GameId} from './diary.ts';
import {levelForXp,rankForLevel,type ProgressionState} from './progression.ts';
import {seededRng} from './rewind.ts';

export const ecUrl='https://movie-in-three-clues.vercel.app/?credits=';
/** Finished games needed before there is enough to make a film about. */
export const ecMinGames=3;
export const ecNameMax=16;

const fields=['level','right','days','solves','first','streak','daily','blitz','survival','wins','awards'] as const;
type Field=typeof fields[number];
/** `hours` is the shape of the day on a 0 to 9 scale, so a link never carries exact play times. */
export type EcFilm=Record<Field,number>&{games:Record<GameId,number>;hours:number[];name:string};

const most=1e6;
const whole=(n:unknown)=>typeof n==='number'&&Number.isFinite(n)&&n>0?Math.min(most,Math.floor(n)):0;
export const cleanName=(v:unknown)=>typeof v==='string'?Array.from(v.replace(/[\p{C}\p{Z}\s]+/gu,' ').trim()).slice(0,ecNameMax).join('').trim():'';
export const gameName=(id:GameId)=>id==='five'?'Quick Five':channelById(id).name;
export const hourName=(h:number)=>`${h%12||12} ${h<12?'AM':'PM'}`;

/** Fewer than three timed games say nothing about a habit, so the clock stays empty until then. */
function shape(hours:readonly number[]){
 const top=Math.max(0,...hours),all=hours.reduce((a,b)=>a+b,0);
 return hours.map(n=>all<3||!n?0:Math.max(1,Math.round(n/top*9)));
}
export function makeFilm(d:Diary,p:Pick<ProgressionState,'xp'|'stats'|'unlocked'>,name=''):EcFilm{
 const s=p.stats;
 return {level:levelForXp(p.xp),right:Math.max(d.right,s.solves),days:d.days.length,solves:s.solves,first:Math.min(s.solves,s.firstClueSolves),streak:s.bestRunStreak,daily:s.bestDailyStreak,blitz:s.bestBlitzSolved,survival:s.bestSurvival,wins:s.wins,awards:Object.keys(p.unlocked).length,
  games:Object.fromEntries(gameIds.map(id=>[id,whole(d.games[id])])) as EcFilm['games'],hours:shape(d.hours),name:cleanName(name)};
}
export const ecTotal=(f:Pick<EcFilm,'games'>)=>gameIds.reduce((n,id)=>n+f.games[id],0);
export const ecReady=(f:Pick<EcFilm,'games'>)=>ecTotal(f)>=ecMinGames;
/** Played games, most played first. Ties keep the site's own order. */
export const ecTop=(f:Pick<EcFilm,'games'>):{id:GameId;n:number}[]=>gameIds.filter(id=>f.games[id]>0).map(id=>({id,n:f.games[id]})).sort((a,b)=>b.n-a.n);
export const ecPeak=(f:Pick<EcFilm,'hours'>):number|null=>{const top=Math.max(...f.hours);return top>0?f.hours.indexOf(top):null;};
export const ecFirstShare=(f:Pick<EcFilm,'first'|'solves'>)=>f.solves?Math.round(Math.min(1,f.first/f.solves)*100):0;

/* ---------- Links ---------- */
/** 1.<fields>.<games>.<hours>: numbers in base 36, hours as 24 digits. */
export const encodeFilm=(f:EcFilm)=>`1.${fields.map(k=>f[k].toString(36)).join('-')}.${gameIds.map(id=>f.games[id].toString(36)).join('-')}.${f.hours.join('')}`;
export const filmUrl=(f:EcFilm)=>`${ecUrl}${encodeFilm(f)}${f.name?`&by=${encodeURIComponent(f.name)}`:''}`;
export function decodeFilm(code:string|null|undefined,by?:string|null):EcFilm|null{
 const [v,a,b,hours,...rest]=(code??'').split('.');
 if(v!=='1'||rest.length||!a||!b||!/^\d{24}$/.test(hours??''))return null;
 const read=(s:string)=>s.split('-').map(x=>/^[0-9a-z]{1,4}$/.test(x)?parseInt(x,36):NaN),nums=read(a),plays=read(b);
 // Games added later sit at the end, so an older link may be shorter than the list. It is never longer.
 if(nums.length!==fields.length||plays.length<15||plays.length>gameIds.length||[...nums,...plays].some(n=>!(n<=most)))return null;
 const f={...Object.fromEntries(fields.map((k,i)=>[k,nums[i]])),games:Object.fromEntries(gameIds.map((id,i)=>[id,plays[i]??0])),hours:[...hours].map(Number),name:cleanName(by)} as EcFilm;
 if(f.first>f.solves||f.level<1||f.level>25||!ecReady(f))return null;
 return f;
}

/* ---------- Casting ---------- */
export type RoleId='breakout'|'sniper'|'night'|'ensemble'|'regular'|'stunt'|'detective'|'roller'|'everyone'|'survivor';
/** `bg`, `ink` and `pop` paint the reveal and the poster. */
export type Role={id:RoleId;name:string;line:string;costar:RoleId;bg:string;ink:string;pop:string};
export const roles:Record<RoleId,Role>={
 breakout:{id:'breakout',name:'The Breakout Star',line:'New in town. Already stealing scenes.',costar:'ensemble',bg:'#ffcf33',ink:'#15110a',pop:'#ff3d6e'},
 sniper:{id:'sniper',name:'The One-Take Wonder',line:'One clue in, answer out. Nobody saw it happen.',costar:'detective',bg:'#ff4b2b',ink:'#150a08',pop:'#ffe9c7'},
 night:{id:'night',name:'The Night Shoot',line:'Best work happens when everyone else is asleep.',costar:'survivor',bg:'#2a1a8a',ink:'#ffffff',pop:'#ffd84d'},
 ensemble:{id:'ensemble',name:'The Ensemble Cast',line:'Never alone in a scene. Never quiet, either.',costar:'breakout',bg:'#ff7ac2',ink:'#1c0714',pop:'#3a1fd1'},
 regular:{id:'regular',name:'The Series Regular',line:'New episode? Already on set.',costar:'roller',bg:'#12b886',ink:'#04140f',pop:'#fff1c2'},
 stunt:{id:'stunt',name:'The Stunt Double',line:'Does it faster. Does it live. Does not read the manual.',costar:'sniper',bg:'#00c2ff',ink:'#03131a',pop:'#ff3b30'},
 detective:{id:'detective',name:'The Lead Detective',line:'Wants every clue. Trusts none of them.',costar:'sniper',bg:'#c9a3ff',ink:'#12071f',pop:'#ffef5a'},
 roller:{id:'roller',name:'The High Roller',line:'Always one more go. This is the one.',costar:'regular',bg:'#0f7a3d',ink:'#ffffff',pop:'#ffd23f'},
 everyone:{id:'everyone',name:'The One-Person Cast',line:'Plays every part. Then plays them again.',costar:'night',bg:'#c6ff3d',ink:'#10160a',pop:'#7a2bff'},
 survivor:{id:'survivor',name:'The Last One Standing',line:'Made it to the sequel. Will make it to the next one.',costar:'stunt',bg:'#8f1024',ink:'#ffffff',pop:'#ffb35c'},
};
export const roleIds=Object.keys(roles) as RoleId[];

const share=(f:EcFilm,ids:readonly GameId[])=>ids.reduce((n,id)=>n+f.games[id],0)/Math.max(1,ecTotal(f));
const lateShare=(f:EcFilm)=>{const all=f.hours.reduce((a,b)=>a+b,0);return all?[22,23,0,1,2,3,4].reduce((n,h)=>n+f.hours[h],0)/all:0;};
const friends:readonly GameId[]=['rooms','main','faceoff','tic','fuse','seen','take'],fast:readonly GameId[]=['cap','cut','scroll','five','beat','jump'],thinky:readonly GameId[]=['practice','read','string','warm','hop'],luck:readonly GameId[]=['claw','box'],dailies:readonly GameId[]=['daily','string','scratch','rewind'];

/** How strongly a film fits each role. The best fit is the casting; the order of `roles` settles a tie. */
export function auditions(f:EcFilm):Record<RoleId,number>{
 const kinds=ecTop(f).length;
 return {
  breakout:.42,
  sniper:f.solves>=8?ecFirstShare(f)/100*1.6:0,
  night:lateShare(f)*1.05,
  ensemble:share(f,friends)*1.25,
  regular:share(f,dailies)*.75+Math.min(1,f.daily/14)*.5,
  stunt:share(f,fast)*.95,
  detective:share(f,thinky)*.85,
  roller:share(f,luck)*1.1,
  everyone:kinds>=8?kinds/gameIds.length*1.15:0,
  survivor:Math.min(1.1,Math.max(f.survival/22,f.streak/16)),
 };
}
export function castRole(f:EcFilm):Role{
 const a=auditions(f);
 return roles[roleIds.reduce((best,id)=>a[id]>a[best]?id:best)];
}
/** The evidence for the casting, in numbers from the film itself. */
export function roleWhy(f:EcFilm,id:RoleId):string{
 const pct=(n:number)=>`${Math.round(n*100)}%`,top=ecTop(f)[0],all=ecTotal(f),peak=ecPeak(f);
 switch(id){
  case 'sniper':return `${ecFirstShare(f)}% of solves on the first clue`;
  case 'night':return `${pct(lateShare(f))} of play time between 10 PM and 5 AM`;
  case 'ensemble':return `${pct(share(f,friends))} of games played with friends`;
  case 'regular':return f.daily>1?`A ${f.daily} day Daily Premiere streak`:`${pct(share(f,dailies))} of games were ones with a daily puzzle`;
  case 'stunt':return `${pct(share(f,fast))} of games played against the clock`;
  case 'detective':return `${pct(share(f,thinky))} of games were slow burners`;
  case 'roller':return `${pct(share(f,luck))} of games at the claw or the box office`;
  case 'everyone':return `${ecTop(f).length} different games played`;
  case 'survivor':return f.survival/22>=f.streak/16?`${f.survival} titles in one Survival run`:`${f.streak} right in a row`;
  default:return peak!==null?`${all} games in, usually around ${hourName(peak)}`:top?`${all} games in, mostly ${gameName(top.id)}`:'';
 }
}

/* ---------- Scenes ---------- */
export type SceneId='leader'|'total'|'top'|'first'|'clock'|'best'|'role'|'roll'|'poster';
/** How long each scene runs, in ms. 0 waits for the player. */
export const sceneMs:Record<SceneId,number>={leader:5200,total:5600,top:0,first:6200,clock:6200,best:5600,role:7600,roll:13000,poster:0};
/** Scenes with nothing to show are cut, so a short history makes a short film. */
export function scenesOf(f:EcFilm):SceneId[]{
 return (['leader','total','top','first','clock','best','role','roll','poster'] as const).filter(s=>
  s==='top'?ecTop(f).length>1:s==='first'?f.solves>=5&&f.first>0:s==='clock'?ecPeak(f)!==null:s==='best'?bests(f).length>0:true);
}
/** Records worth a scene, best first. */
export function bests(f:EcFilm):{id:Field;value:number;label:string}[]{
 const rows:[Field,string,number,number][]=[['streak','right in a row',3,8],['daily','day Daily Premiere streak',2,7],['survival','titles in one Survival run',5,20],['blitz','titles in one Blitz run',3,10],['wins',f.wins===1?'match won':'matches won',1,5],['awards',f.awards===1?'achievement':'achievements',1,12]];
 return rows.filter(([id,,from])=>f[id]>=from).sort((a,b)=>f[b[0]]/b[3]-f[a[0]]/a[3]).map(([id,label])=>({id,value:f[id],label})).slice(0,4);
}

/** The quiz inside the film: four games, one of them the most played. Null when the top spot is shared. */
export function topQuiz(f:EcFilm):{answer:GameId;options:GameId[]}|null{
 const top=ecTop(f);if(top.length<2||top[0].n===top[1].n)return null;
 const rng=seededRng(encodeFilm(f)),rest=top.slice(1,4).map(t=>t.id),unplayed=gameIds.filter(id=>!f.games[id]);
 while(rest.length<3&&unplayed.length)rest.push(unplayed.splice(Math.floor(rng()*unplayed.length),1)[0]);
 const options=[top[0].id,...rest];
 for(let i=options.length-1;i>0;i--){const j=Math.floor(rng()*(i+1));[options[i],options[j]]=[options[j],options[i]];}
 return {answer:top[0].id,options};
}

export function clockLine(h:number):string{
 return h<5?'The rest of the world was asleep.':h<9?'Before breakfast. Respect.':h<12?'Definitely not during a meeting.':h<14?'Lunch break, well spent.':h<18?'The afternoon slump never stood a chance.':h<22?'Prime time, literally.':'One more round before bed. Sure.';
}

/** The rolling credits. Jobs are jokes; names and numbers are the player's own. */
export function rollOf(f:EcFilm):{job:string;names:string[]}[]{
 const top=ecTop(f),role=castRole(f),peak=ecPeak(f),out:{job:string;names:string[]}[]=[
  {job:'Starring',names:[f.name||'You']},
  {job:'As',names:[role.name]},
  {job:'Directed by',names:[gameName(top[0].id)]},
 ];
 if(top.length>1)out.push({job:'Supporting cast',names:top.slice(1,6).map(t=>gameName(t.id))});
 if(peak!==null)out.push({job:'Shot on location at',names:[hourName(peak)]});
 if(f.first)out.push({job:'Did not need clue two',names:[`${f.first} ${f.first===1?'time':'times'}`]});
 if(f.streak>1)out.push({job:'Stunts',names:[`${f.streak} right in a row`]});
 const missed=gameIds.filter(id=>!f.games[id]);
 if(missed.length)out.push({job:missed.length===1?'Cut from this version':'Cut from this version, available in the sequel',names:missed.slice(0,3).map(gameName)});
 out.push({job:'Rank at time of filming',names:[`${rankForLevel(f.level).name}, level ${f.level}`]},{job:'Catering',names:['Popcorn']});
 return out;
}

/* ---------- Two films ---------- */
export type Chemistry={score:number;title:string;line:string};
/** How well two players go together: mostly which games they share, then their roles and their hours. */
export function chemistry(a:EcFilm,b:EcFilm):Chemistry{
 const dot=(x:number[],y:number[])=>x.reduce((n,v,i)=>n+v*y[i],0),alike=(x:number[],y:number[])=>{const d=Math.sqrt(dot(x,x)*dot(y,y));return d?dot(x,y)/d:0;};
 const plays=(f:EcFilm)=>gameIds.map(id=>Math.sqrt(f.games[id])),ra=castRole(a),rb=castRole(b);
 const pair=ra.costar===rb.id||rb.costar===ra.id?1:ra.id===rb.id?.6:.25;
 const score=Math.max(4,Math.min(99,Math.round(alike(plays(a),plays(b))*62+pair*25+alike(a.hours,b.hours)*13)));
 return {score,...(score>=80?{title:'Box office gold',line:'Give these two a franchise.'}:score>=58?{title:'Buddy movie',line:'Bickering in act one. Inseparable by the credits.'}:score>=35?{title:'Enemies to friends',line:'It takes a car chase, but they get there.'}:{title:'Opposite genres',line:'One wants a comedy. One wants a heist. Both want popcorn.'})};
}

export const ecShareText=(f:EcFilm)=>`I got cast as ${castRole(f).name} in my Three Clues End Credits 🎬\nWatch my film, then roll yours: ${filmUrl(f)}`;

/** A made-up film for people with no history yet. The screen always labels it as a sample. */
export const sampleFilm:EcFilm={level:9,right:214,days:12,solves:96,first:31,streak:9,daily:5,blitz:11,survival:13,wins:2,awards:8,
 games:{rooms:4,claw:6,scroll:17,cut:5,box:3,main:1,read:0,string:2,faceoff:0,scratch:3,cap:8,rewind:0,daily:7,practice:6,five:4,tic:0,warm:0,beat:0,fuse:0,seen:0,hop:0,take:0,jump:0},
 hours:[8,9,5,1,0,0,0,0,1,0,0,1,2,0,0,1,0,1,2,2,3,4,5,7],name:''};
