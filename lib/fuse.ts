// Short Fuse: one lit bomb, two to eight players, one phone. Tap a movie that fits and the bomb moves on.
// Whoever holds it when it blows loses a life. Pure rules only (no DOM, no clock): the screen says how many ms went by.
import type {Movie} from './movie-bank.ts';
import {cleanCap,clueLeaks} from './cap.ts';
import {ruleBook,type Rule} from './directors-cut.ts';
import type {RoleId} from './end-credits.ts';
import {practicePools,shuffle,type PracticePool} from './practice.ts';
import {seededRng} from './rewind.ts';
import type {ShareCardData} from './share-card.ts';

export const fuStorageKey='three-clues-fuse-v1';
export const fuUrl='https://movie-in-three-clues.vercel.app/?fuse=1';
export const fuMinPlayers=2,fuMaxPlayers=8,fuNameMax=12;
export const fuOptions=6;
/** A wrong tap burns this much fuse, and holds the posters still for a moment so nobody can drum on all six. */
export const fuMissMs=3000,fuMissLockMs=650;
/** Pass it on faster than this and the next player gets a dirty trick. */
export const fuQuickMs=3500;

/* ---------- Questions ---------- */
export type FuKind='title'|'number'|'language'|'year'|'star'|'director'|'clue';
/** `fits` holds the right posters: two of the six, or one for a clue. */
export type FuQuestion={kind:FuKind;lead:string;rule:string;options:number[];fits:number[]};

function wording(kind:Exclude<FuKind,'clue'>,rule:string,show:boolean):[string,string]{
 const thing=show?'show':'movie';
 switch(kind){
  case 'title':return ['Tap a title that’s','One word long'];
  case 'number':return ['Tap a title with','A number'];
  case 'language':return ['Tap a',rule.replace(/(movies|shows)$/,thing)];
  case 'star':return [`Tap a ${thing} starring`,rule];
  case 'director':return [`Tap a ${thing} directed by`,rule];
  case 'year':{const decade=/^\d+s$/.test(rule),from=/ or later$/.test(rule);return [`Tap a ${thing} ${show?'that began':'made'}${decade?' in the':from?' in':''}`,rule];}
 }
}
const tidy=(c:string)=>c.replace(/\s*Title hint:.*$/,'').replace(/\.\.$/,'.').trim();
const clueMax=96;

/**
 * The credits on file stop at the top few names. These are further appearances (supporting parts, voices, cameos) that a player
 * may well know, so these posters are never dealt as wrong answers to that name. It only ever removes options, so it can be generous.
 */
const alsoIn:Record<string,readonly string[]>={
 'Shah Rukh Khan':['Billu','Brahmastra Part One: Shiva'],
 'Kareena Kapoor':['Kabhi Khushi Kabhie Gham','Don','Billu'],
 'Amitabh Bachchan':['Jodhaa Akbar','Ra.One','Lagaan','The Great Gatsby'],
 'Rani Mukerji':['Kabhi Khushi Kabhie Gham','Kal Ho Naa Ho','Rab Ne Bana Di Jodi'],
 'Ajay Devgn':['Gangubai Kathiawadi','RRR'],'Irrfan Khan':['Haider'],'Tabu':['Main Hoon Na'],'Paresh Rawal':['Bhool Bhulaiyaa'],
 'John Abraham':['Kabhi Alvida Naa Kehna'],'Deepika Padukone':['Billu','Brahmastra Part One: Shiva'],
 'Abhishek Bachchan':['Bhool Bhulaiyaa'],
 'Brad Pitt':['Being John Malkovich','Deadpool 2','Interview with the Vampire'],
 'Liam Neeson':['The Dark Knight Rises','The Lego Movie','Gangs of New York','Ted 2','Star Wars: Episode I - The Phantom Menace','Love Actually'],
 'Harrison Ford':['Apocalypse Now','Anchorman: The Legend of Ron Burgundy'],
 'Bradley Cooper':['10 Cloverfield Lane','Yes Man'],
 'Emma Watson':['This Is the End','Noah'],'Gary Oldman':['The Book of Eli','The Fifth Element','Kung Fu Panda 2'],
 'Robert Downey Jr.':['The Incredible Hulk','Zodiac','Tropic Thunder'],'Rachel McAdams':['Midnight in Paris','Southpaw','Spotlight'],
 'Morgan Freeman':['War of the Worlds','Now You See Me 2','The Lego Movie','Ted 2','Lucy','Oblivion','Unforgiven','Seven','Se7en'],
 'Ralph Fiennes':['The Lego Movie','The Hurt Locker','Skyfall','Spectre','Clash of the Titans'],
 'James Franco':['Dawn of the Planet of the Apes','The Interview','The Green Hornet','Sausage Party'],
 'Johnny Depp':['Platoon','21 Jump Street','A Nightmare on Elm Street'],
 'Tom Hanks':['The Simpsons Movie','Elvis','Toy Story 2','Toy Story 3','Cars'],
 'Matt Damon':['Interstellar','Deadpool 2','Saving Private Ryan','Good Will Hunting','Thor: Ragnarok'],
 'Vin Diesel':['Saving Private Ryan','Guardians of the Galaxy','The Iron Giant','The Fast and the Furious: Tokyo Drift'],
 'Will Smith':['Jersey Girl'],'Natalie Portman':['Star Wars: Episode I - The Phantom Menace','Mars Attacks!','Zoolander'],
 'Ewan McGregor':['Black Hawk Down','Robots'],'Tommy Lee Jones':['Captain America: The First Avenger','No Country for Old Men','Jason Bourne'],
 'Hugh Jackman':['Happy Feet','Night at the Museum: Secret of the Tomb','Rise of the Guardians','X-Men: First Class','X-Men: Apocalypse','Deadpool'],
 'Scarlett Johansson':['Chef','Captain America: Civil War','Iron Man 2','Her','Hail, Caesar!'],
 'Famke Janssen':['The Wolverine','Hansel & Gretel: Witch Hunters'],'Mark Wahlberg':['Ted','Ted 2'],
 'Arnold Schwarzenegger':['Terminator Salvation','The Expendables','The Expendables 2','The Expendables 3'],
 'Guy Pearce':['Iron Man 3','Prometheus','The Hurt Locker','The King\'s Speech'],
 'Bruce Willis':['Ocean\'s Twelve','The Expendables','The Expendables 2','Grindhouse','Sin City','Pulp Fiction','G.I. Joe: Retaliation'],
 'Owen Wilson':['Anchorman: The Legend of Ron Burgundy','Meet the Parents','Meet the Fockers','Night at the Museum','Armageddon','The Royal Tenenbaums','Cars','Cars 2'],
 'John Leguizamo':['Romeo + Juliet','Kick-Ass 2'],'Daniel Craig':['The Adventures of Tintin','Lara Croft: Tomb Raider'],
 'George Clooney':['From Dusk Till Dawn','Gravity','South Park: Bigger Longer & Uncut'],'Jim Carrey':['Anchorman 2: The Legend Continues','Kick-Ass 2'],
 'Mark Ruffalo':['Iron Man 3','Collateral','Thor: Ragnarok'],'Kristen Stewart':['Panic Room','Jumper','Into the Wild'],
 'Woody Harrelson':['No Country for Old Men','Seven Pounds','2012','Friends with Benefits'],'Emma Stone':['Birdman','The Croods','Superbad','Friends with Benefits'],
 'Al Pacino':['Ocean\'s Thirteen'],'Robert De Niro':['Shark Tale','American Hustle','Jackie Brown','Meet the Parents','Meet the Fockers'],
 'Kevin Spacey':['Superman Returns','Moon','Horrible Bosses','A Bug\'s Life','Austin Powers in Goldmember'],
 'Ben Stiller':['The Royal Tenenbaums','Anchorman: The Legend of Ron Burgundy','Friends with Benefits','Happy Gilmore'],
 'Anne Hathaway':['Interstellar','Les Misérables','Rio','Alice Through the Looking Glass'],'Jennifer Aniston':['The Iron Giant','Bruce Almighty'],
 'Josh Brolin':['Guardians of the Galaxy','American Gangster','Men in Black 3','Sicario','Everest','Avengers: Age of Ultron'],
 'Cameron Diaz':['Fear and Loathing in Las Vegas','Being John Malkovich','Gangs of New York'],'Angelina Jolie':['Shark Tale','Kung Fu Panda 2','Sky Captain and the World of Tomorrow'],
 'Julianne Moore':['The Lost World: Jurassic Park','The Fugitive','The Hunger Games: Mockingjay - Part 1','The Hunger Games: Mockingjay - Part 2','Children of Men','The Big Lebowski'],
 'Jason Statham':['Collateral','Fast & Furious 6','Snatch','The Italian Job','Furious 7'],'Chloë Grace Moretz':['Hugo','The Equalizer','Dark Shadows','Neighbors 2: Sorority Rising'],
 'Robin Williams':['Robots','Happy Feet','Insomnia','Good Will Hunting','A.I. Artificial Intelligence'],'Ben Affleck':['Suicide Squad','Good Will Hunting','Shakespeare in Love'],
 'Tom Cruise':['Tropic Thunder','Austin Powers in Goldmember'],'Chris Evans':['Ant-Man','Thor: The Dark World','Scott Pilgrim vs. the World'],
 'Kate Beckinsale':['The Aviator','Pearl Harbor','Click'],'Simon Pegg':['The Adventures of Tintin','Ice Age: Dawn of the Dinosaurs','Ice Age: Continental Drift','The World\'s End'],
 'Ron Perlman':['Tangled','Fantastic Beasts and Where to Find Them','Drive','Blade II'],
 'Jonah Hill':['Django Unchained','Night at the Museum: Battle of the Smithsonian','The Lego Movie','Megamind','The 40 Year Old Virgin','Click','How to Train Your Dragon 2','Sausage Party','Evan Almighty'],
 'Michael Keaton':['Minions','Cars','Toy Story 3','Jackie Brown'],
 'Samuel L. Jackson':['GoodFellas','Iron Man 2','Thor','Captain America: The First Avenger','Captain America: The Winter Soldier','The Avengers','Avengers: Age of Ultron','Inglourious Basterds','Kill Bill: Vol. 2','Django Unchained','Jurassic Park','RoboCop','Kingsman: The Secret Service','The Incredibles','Iron Man','Jumper','Star Wars: Episode I - The Phantom Menace','Die Hard: With a Vengeance','Jackie Brown','Unbreakable','True Romance'],
 'Steve Carell':['Anchorman: The Legend of Ron Burgundy','Bruce Almighty','Little Miss Sunshine','Despicable Me','Despicable Me 2','Minions','The Big Short','Crazy, Stupid, Love.'],
 'Amy Adams':['Catch Me If You Can','Man of Steel','Her','Night at the Museum: Battle of the Smithsonian','American Hustle'],
 'Nicolas Cage':['Kick-Ass','The Croods','Face/Off','Grindhouse'],'Helena Bonham Carter':['Les Misérables','The King\'s Speech','Fight Club','Terminator Salvation','Planet of the Apes','Harry Potter and the Half-Blood Prince'],
 'Jeremy Renner':['Thor','Avengers: Age of Ultron','Captain America: Civil War','American Hustle','28 Weeks Later','The Town','S.W.A.T.'],
 'Seth Rogen':['Anchorman: The Legend of Ron Burgundy','Donnie Darko','Horrible Bosses','Paul','Kung Fu Panda 2','Monsters vs Aliens','Superbad','The 40 Year Old Virgin','Steve Jobs','Sausage Party','Horton Hears a Who!'],
 'Chris Hemsworth':['Star Trek','The Cabin in the Woods','Snow White and the Huntsman','Doctor Strange'],'Mila Kunis':['Ted','Black Swan','Date Night'],
 'Johnny Knoxville':['Men in Black II'],'Leonardo DiCaprio':['Django Unchained'],'Denzel Washington':['Philadelphia'],
};

/** `well` is the curated pool; `all` adds every other title with a poster, which is what makes the Hollywood names possible.
 * Deals questions one at a time. The same seed and pool always deal the same list, and `deal(n)` can be asked for in any order. */
export function fuseDealer(well:readonly number[],all:readonly number[],bank:readonly Movie[],seed:string):(n:number)=>FuQuestion{
 const rng=seededRng(`fuse:${seed}`),once=(from:readonly number[])=>{const names=new Set<string>();return from.filter(i=>!names.has(bank[i].title)&&!!names.add(bank[i].title));},ids=once(well);
 const book=ruleBook(ids,once(all),bank),show=bank[ids[0]]?.region==='tv',dealt:FuQuestion[]=[],recent:number[]=[];let lately:string[]=[];
 const usable=(r:Rule)=>r.fits.length>=3;
 const pools=Object.fromEntries(Object.entries(book).map(([k,rules])=>[k,rules.filter(usable)])) as typeof book;
 // Names come up most, because that is where the arguments are. TV has no credits on file, so it leans on the rest.
 const bag:FuKind[]=(['star','star','star','director','year','clue','language','title','star','year','clue','number'] as const).filter(k=>k==='clue'||pools[k].length>0);
 let queue:FuKind[]=[];
 const fresh=(from:readonly number[],n:number)=>{const s=shuffle(from,rng);return [...s.filter(i=>!recent.includes(i)),...s.filter(i=>recent.includes(i))].slice(0,n);};
 function clue():FuQuestion|null{
  for(const id of fresh(ids,80)){
   const m=bank[id],lines=m.clues.map(tidy).filter(c=>c.length>=24&&c.length<=clueMax&&!clueLeaks(m,c));if(!lines.length)continue;
   const rule=lines[Math.floor(rng()*lines.length)],wrong=fresh(ids.filter(i=>i!==id&&cleanCap(bank[i],m,rule)),fuOptions-1);
   if(wrong.length===fuOptions-1)return {kind:'clue',lead:`Tap the ${show?'show':'movie'}`,rule,options:shuffle([id,...wrong],rng),fits:[id]};
  }
  return null;
 }
 function ruled(kind:Exclude<FuKind,'clue'>):FuQuestion|null{
  const rules=pools[kind],named=kind==='star'||kind==='director';
  // A mixed pool calls Indian names as often as Hollywood ones, whoever has more titles on file.
  const sides=[...new Set(rules.map(r=>bank[r.fits[0]].region))],side=sides[Math.floor(rng()*sides.length)];
  const order=shuffle(named?rules.filter(r=>bank[r.fits[0]].region===side):rules,rng);
  for(const r of [...order.filter(x=>!lately.includes(x.rule)),...order.filter(x=>lately.includes(x.rule))]){
   const fits=fresh(r.fits,2),also=alsoIn[r.rule]??[],wrong=fresh(r.not().filter(i=>!r.fits.includes(i)&&!also.includes(bank[i].title)),fuOptions-2);
   if(fits.length<2||wrong.length<fuOptions-2)continue;
   lately=[...lately,r.rule].slice(-14);
   const [lead,rule]=wording(kind,r.rule,show);
   return {kind,lead,rule,options:shuffle([...fits,...wrong],rng),fits};
  }
  return null;
 }
 function next():FuQuestion{
  for(let tries=0;tries<40;tries++){
   if(!queue.length)queue=shuffle(bag,rng);
   const kind=queue.shift()!;
   // Never the same kind twice running, unless it is a name.
   if(kind!=='star'&&dealt.at(-1)?.kind===kind&&bag.length>1)continue;
   const q=kind==='clue'?clue():ruled(kind);
   if(q){recent.push(...q.options);if(recent.length>60)recent.splice(0,recent.length-60);return q;}
  }
  throw new Error('no question fits this pool');
 }
 return n=>{while(dealt.length<=n)dealt.push(next());return dealt[n];};
}

/* ---------- Dirty tricks ---------- */
export type FuTrick='flip'|'blur'|'double'|'swap';
export const fuTricks:Record<FuTrick,{name:string;line:string}>={
 flip:{name:'Upside down',line:'Your posters are upside down.'},
 blur:{name:'Out of focus',line:'Your posters start out blurry.'},
 double:{name:'Double trouble',line:'Find both posters that fit.'},
 swap:{name:'Musical chairs',line:'Your posters keep swapping places.'},
};
const trickIds=Object.keys(fuTricks) as FuTrick[];

/* ---------- The players ---------- */
/** Eight of the End Credits mascots, with the colour each player's screen turns. Every colour takes dark ink. */
export const fuFaces:readonly {role:RoleId;color:string}[]=[
 {role:'breakout',color:'#ffd23f'},{role:'stunt',color:'#ff7a4d'},{role:'night',color:'#b79bff'},{role:'detective',color:'#4fd8ff'},
 {role:'survivor',color:'#ff7fb6'},{role:'sniper',color:'#9be84a'},{role:'everyone',color:'#4fe3b4'},{role:'roller',color:'#f3a0ff'},
];
export type FuPlayer={name:string;face:number;bot:boolean;lives:number;passes:number;misses:number;quick:number;out:number|null};

/* ---------- The bomb ---------- */
export const fuFuses=[
 {value:'short',label:'Short',hint:'10 to 22 seconds',from:10000,to:22000},
 {value:'normal',label:'Normal',hint:'18 to 38 seconds',from:18000,to:38000},
 {value:'long',label:'Long',hint:'35 to 70 seconds',from:35000,to:70000},
] as const;
export type FuFuse=typeof fuFuses[number]['value'];
export type FuBoom={round:number;victim:number;passes:number;turn:number};
export type FuGame={
 seed:string;fuse:FuFuse;solo:boolean;lives:number;players:FuPlayer[];
 round:number;holder:number;turn:number;held:number;           // `turn` is also which question is up; `held` is ms since it was dealt
 left:number;total:number;tight:number;roundPasses:number;     // ms of fuse left, how long it was, and how many passes have come down to the wire
 trick:FuTrick|null;lastTrick:FuTrick|null;found:number[];crossed:number[];
 closest:{player:number;ms:number}|null;log:FuBoom[];blown:boolean;
};
export const cleanName=(v:unknown)=>typeof v==='string'?v.replace(/[\p{C}<>]/gu,'').replace(/\s+/g,' ').trimStart().slice(0,fuNameMax):'';
const fuseMs=(g:Pick<FuGame,'seed'|'fuse'>,round:number)=>{const f=fuFuses.find(x=>x.value===g.fuse)!;return Math.round(f.from+seededRng(`fuse-len:${g.seed}:${round}`)()*(f.to-f.from));};

export function startFuse(o:{seed:string;names:readonly string[];fuse:FuFuse;lives:number;solo?:boolean}):FuGame{
 const total=fuseMs(o,0),first=Math.floor(seededRng(`fuse-first:${o.seed}`)()*o.names.length);
 return {seed:o.seed,fuse:o.fuse,solo:!!o.solo,lives:o.lives,round:0,holder:first,turn:0,held:0,left:total,total,tight:0,roundPasses:0,trick:null,lastTrick:null,found:[],crossed:[],closest:null,log:[],blown:false,
  players:o.names.map((name,i)=>({name:name.trim()||`Player ${i+1}`,face:i%fuFaces.length,bot:!!o.solo&&i>0,lives:o.lives,passes:0,misses:0,quick:0,out:null}))};
}
export const alive=(g:Pick<FuGame,'players'>)=>g.players.filter(p=>p.lives>0).length;
export const fuOver=(g:FuGame)=>g.blown&&(alive(g)<2||g.solo&&g.players[0].lives<=0);
/** Next player round the circle who is still in. */
export function nextHolder(g:Pick<FuGame,'players'|'holder'>):number{
 for(let i=1;i<=g.players.length;i++){const at=(g.holder+i)%g.players.length;if(g.players[at].lives>0)return at;}
 return g.holder;
}
/** A pass on a nearly dead fuse always leaves the next player a fair look, but less of one each time. */
export const mercyMs=(tight:number)=>Math.max(2600,5200-tight*650);

/** Time passes. Once the fuse is gone the holder loses a life. */
export function burn(g:FuGame,ms:number):FuGame{
 if(g.blown||ms<=0)return g;
 const left=g.left-ms;
 return left>0?{...g,left,held:g.held+ms}:explode({...g,left:0,held:g.held+ms});
}
/** Passing the phone takes a moment. The fuse keeps going if somebody stalls, but it never blows in mid-air. */
export const dawdle=(g:FuGame,ms:number):FuGame=>g.blown?g:{...g,left:Math.max(Math.min(g.left,1500),g.left-Math.max(0,ms))};
/** Checks the trick against the question it landed on: "find both" needs two, and with reduced motion nothing blurs or moves. */
export function settleTrick(g:FuGame,q:FuQuestion,calm=false):FuGame{
 const bad=(t:FuTrick)=>t==='double'?q.fits.length<2:calm&&(t==='swap'||t==='blur');
 if(!g.trick||!bad(g.trick))return g;
 const trick=q.fits.length>1?'double':'flip';return {...g,trick,lastTrick:trick};
}
function explode(g:FuGame):FuGame{
 const players=g.players.map((p,i)=>i===g.holder?{...p,lives:p.lives-1,out:p.lives===1?g.round:null}:p);
 return {...g,players,blown:true,log:[...g.log,{round:g.round,victim:g.holder,passes:g.roundPasses,turn:g.turn}]};
}
export type FuTap='pass'|'half'|'miss'|'none';
export const fuNeeds=(g:Pick<FuGame,'trick'>,q:FuQuestion)=>g.trick==='double'?q.fits.length:1;
export function tapPoster(g:FuGame,q:FuQuestion,id:number):{game:FuGame;result:FuTap}{
 if(g.blown||!q.options.includes(id)||g.found.includes(id)||g.crossed.includes(id))return {game:g,result:'none'};
 const me=(more:(p:FuPlayer)=>Partial<FuPlayer>)=>g.players.map((p,i)=>i===g.holder?{...p,...more(p)}:p);
 if(!q.fits.includes(id)){
  // A wrong tap can shorten the fuse to almost nothing, but the bang itself always comes from the clock.
  return {game:{...g,players:me(p=>({misses:p.misses+1})),crossed:[...g.crossed,id],left:Math.max(Math.min(g.left,400),g.left-fuMissMs)},result:'miss'};
 }
 const found=[...g.found,id];
 if(found.length<fuNeeds(g,q))return {game:{...g,found},result:'half'};
 const quick=g.held<fuQuickMs,holder=nextHolder(g),mercy=mercyMs(g.tight),saved=g.left<mercy,added=saved?mercy-g.left:0;
 const options=trickIds.filter(t=>t!==g.lastTrick),trick=quick?options[Math.floor(seededRng(`fuse-trick:${g.seed}:${g.turn}`)()*options.length)]:null;
 return {result:'pass',game:{...g,players:me(p=>({passes:p.passes+1,quick:p.quick+(quick?1:0)})),holder,turn:g.turn+1,held:0,left:g.left+added,total:g.total+added,tight:g.tight+(saved?1:0),roundPasses:g.roundPasses+1,
  trick,lastTrick:trick??g.lastTrick,found:[],crossed:[],closest:!g.closest||g.left<g.closest.ms?{player:g.holder,ms:Math.round(g.left)}:g.closest}};
}
/** A new bomb. Whoever just blew up is holding the phone, so they start, unless they are out. */
export function nextBomb(g:FuGame):FuGame{
 if(!g.blown||fuOver(g))return g;
 const round=g.round+1,total=fuseMs(g,round),holder=g.players[g.holder].lives>0?g.holder:nextHolder(g);
 return {...g,round,holder,turn:g.turn+1,held:0,left:total,total,tight:0,roundPasses:0,trick:null,found:[],crossed:[],blown:false};
}
/** How the bomb looks and ticks: 0 calm, 1 nervous, 2 sweating. It never says how close the end of "sweating" is. */
export const moodOf=(g:Pick<FuGame,'left'|'total'>):0|1|2=>{const gone=1-g.left/g.total;return gone<.38?0:gone<.68?1:2;};
/** Time between ticks. It stops speeding up once the bomb sweats, so the last seconds stay a surprise. */
export const tickMs=(g:Pick<FuGame,'left'|'total'>)=>Math.round(880-640*Math.min(1,Math.max(0,1-g.left/g.total)/.72));

/* ---------- Bots ---------- */
export type FuLevel='chill'|'sharp'|'brutal';
export const fuLevels:readonly {value:FuLevel;label:string;from:number;to:number;miss:number}[]=[
 {value:'chill',label:'Chill',from:3200,to:8200,miss:.34},
 {value:'sharp',label:'Sharp',from:2400,to:6000,miss:.2},
 {value:'brutal',label:'Brutal',from:1700,to:4200,miss:.08},
];
export const fuBotNames=['Dolly','Gaffer','Boom'] as const;
/** Everything a bot will tap on this turn, and when. Tricks slow them down too. */
export function botTaps(g:Pick<FuGame,'seed'|'turn'|'trick'>,q:FuQuestion,level:FuLevel):{at:number;id:number}[]{
 const b=fuLevels.find(l=>l.value===level)??fuLevels[1],rng=seededRng(`fuse-bot:${g.seed}:${g.turn}`),out:{at:number;id:number}[]=[];
 let at=(b.from+rng()*(b.to-b.from))*(g.trick&&g.trick!=='double'?1.3:1);
 const wrong=q.options.filter(o=>!q.fits.includes(o)),right=shuffle(q.fits,rng).slice(0,fuNeeds(g,q));
 if(rng()<b.miss){out.push({at:Math.round(at),id:wrong[Math.floor(rng()*wrong.length)]});at+=900+rng()*1500;}
 for(const id of right){out.push({at:Math.round(at),id});at+=700+rng()*900;}
 return out;
}

/* ---------- Results ---------- */
/** Best first: whoever is still in, then whoever lasted longest, then passes. */
export function fuStandings(g:FuGame):number[]{
 const last=(p:FuPlayer)=>p.out??Infinity;
 return g.players.map((_,i)=>i).sort((a,b)=>{const p=g.players[a],q=g.players[b];return last(q)===last(p)?q.lives-p.lives||q.passes-p.passes||a-b:last(q)-last(p);});
}
/** In a solo game that ends early the bots are still standing, so the player's place counts everyone left. */
export const fuPlace=(g:FuGame,i:number)=>fuStandings(g).indexOf(i)+1;
export const fuWinner=(g:FuGame)=>fuOver(g)?fuStandings(g)[0]:null;
export const fuPasses=(g:FuGame)=>g.players.reduce((n,p)=>n+p.passes,0);
export const seconds=(ms:number)=>`${(Math.max(0,ms)/1000).toFixed(1)}s`;
export type FuAward={player:number;title:string;line:string};
/** Little prizes for the end screen. Each needs a clear winner, so a tie hands out nothing. */
export function fuAwards(g:FuGame):FuAward[]{
 const out:FuAward[]=[],top=(value:(p:FuPlayer)=>number,least:number)=>{const v=g.players.map(value),m=Math.max(...v);return m>=least&&v.filter(x=>x===m).length===1?v.indexOf(m):-1;};
 const times=(n:number,what:string,many=`${what}s`)=>`${n} ${n===1?what:many}`;
 if(g.closest&&g.closest.ms<3000)out.push({player:g.closest.player,title:'Closest call',line:`Passed with ${seconds(g.closest.ms)} left`});
 const hot=top(p=>p.passes,3);if(hot>=0)out.push({player:hot,title:'Hot hands',line:times(g.players[hot].passes,'pass','passes')});
 const mean=top(p=>p.quick,2);if(mean>=0)out.push({player:mean,title:'Menace',line:times(g.players[mean].quick,'dirty trick')});
 const butter=top(p=>p.misses,2);if(butter>=0)out.push({player:butter,title:'Butterfingers',line:times(g.players[butter].misses,'wrong tap')});
 return out;
}

/* ---------- Saved setup, sharing ---------- */
export type FuPrefs={solo:boolean;names:string[];pool:PracticePool;fuse:FuFuse;lives:number;level:FuLevel;streak:number;best:number};
export const fuDefaults:FuPrefs={solo:false,names:['','',''],pool:'mixed',fuse:'normal',lives:2,level:'sharp',streak:0,best:0};
export function parseFuPrefs(raw:string|null|undefined):FuPrefs{
 try{
  const d=JSON.parse(raw||'{}')??{},count=(v:unknown)=>typeof v==='number'&&Number.isFinite(v)&&v>0?Math.min(9999,Math.floor(v)):0;
  const names=Array.isArray(d.names)?d.names.slice(0,fuMaxPlayers).map(cleanName):[];
  return {solo:d.solo===true,names:names.length>=fuMinPlayers?names:fuDefaults.names,pool:practicePools.find(p=>p.value===d.pool)?.value??'mixed',fuse:fuFuses.find(f=>f.value===d.fuse)?.value??'normal',
   lives:[1,2,3].includes(d.lives)?d.lives:2,level:fuLevels.find(l=>l.value===d.level)?.value??'sharp',streak:count(d.streak),best:count(d.best)};
 }catch{return fuDefaults;}
}
/** Wins in a row against the bots. */
export const withResult=(p:FuPrefs,won:boolean):FuPrefs=>{const streak=won?p.streak+1:0;return {...p,streak,best:Math.max(p.best,streak)};};

const ordinal=(n:number)=>`${n}${n===1?'st':n===2?'nd':n===3?'rd':'th'}`;
const nameOf=(g:FuGame,i:number)=>g.solo&&i===0?'I':g.players[i].name;
export function fuHeadline(g:FuGame){
 const w=fuStandings(g)[0];
 return g.solo?(w===0?'I outlasted three bots':`I finished ${ordinal(fuPlace(g,0))} of ${g.players.length} against the bots`):`${g.players[w].name} outlasted ${g.players.length-1===1?g.players[fuStandings(g)[1]].name:`${g.players.length-1} friends`}`;
}
/** Spoiler-free: who blew up, never which posters. */
export function fuShareText(g:FuGame){
 const line=g.solo?`\n${g.log.map(b=>b.victim===0?'💥':'😎').join('')}`:`\n${g.log.map(b=>`💥 ${g.players[b.victim].name}`).join('\n')}`;
 const call=g.closest?` · closest call ${seconds(g.closest.ms)} (${nameOf(g,g.closest.player)==='I'?'me':g.players[g.closest.player].name})`:'';
 return `Three Clues · Short Fuse 💣\n${fuHeadline(g)}.${line}\n${fuPasses(g)} passes${call}\nLight one: ${fuUrl}`;
}
export function fuCardData(g:FuGame):ShareCardData{
 const order=fuStandings(g),who=g.solo?0:order[0],me=g.players[who];
 return {kind:'fuse',mode:'SHORT FUSE',subtitle:g.solo?(order[0]===0?'Outlasted three bots':`${ordinal(fuPlace(g,0))} of ${g.players.length} against the bots`):`${me.name} is the last one standing`,score:me.passes,scoreLabel:'BOMBS PASSED',
  cells:g.log.map(b=>b.victim===who?'miss':'hi'),
  stats:[{label:'PLAYERS',value:String(g.players.length)},{label:'ALL PASSES',value:String(fuPasses(g))},{label:'CLOSEST CALL',value:g.closest?seconds(g.closest.ms):'–'}],
  gridTitle:'BOMB BY BOMB',legend:[['hi','SAFE'],['miss','BOOM']],tagline:'Think you can hold it?'};
}
