'use client';
import {useCallback,useEffect,useMemo,useRef,useState,type CSSProperties,type PointerEvent as ReactPointerEvent} from 'react';
import {createPortal} from 'react-dom';
import {Check,Clapperboard,Heart,Link2,Pause,Play,RotateCcw,Trophy,X} from 'lucide-react';
import {Art} from '@/components/cap-game';
import {CountUp,usePrimeJuice} from '@/components/juice';
import {ShareCardButton} from '@/components/share-card-button';
import {launchConfetti} from '@/lib/confetti';
import {buildScenes,creditsOf,crosses,cutPoster,dcBest,dcCardData,dcCleanBonus,dcCluePoints,dcFinished,dcHits,dcMultiplier,dcScenes,dcShareText,dcStorageKey,dcTakes,fitting,flightAt,inAir,letFall,parseDcBests,saveDcBest,sceneCuts,sceneDone,splitBox,startCut,toLocal,wasCut,wrapScene,wrongBecause,type DcBests,type DcRun,type DcScene,type Pt} from '@/lib/directors-cut';
import {movies,activeMovieIds} from '@/lib/game';
import {juice,vibrate} from '@/lib/juice';
import {playChain,playJuice,playSlice} from '@/lib/juice-sound';
import {buildPosterIndex,posterMap,posterSourcesUrl,posterUrl,type PosterSources} from '@/lib/poster-peek';
import {poolIndices,practicePools,type PracticePool} from '@/lib/practice';
import {awardProgress} from '@/lib/progression-store';
import {newSeed,parseChallenge} from '@/lib/rewind';

const reduced=()=>!!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const readBests=()=>{try{return parseDcBests(localStorage.getItem(dcStorageKey));}catch{return {};}};
const writeBests=(bests:DcBests)=>{try{localStorage.setItem(dcStorageKey,JSON.stringify({bests}));}catch{}};
const param=(k:string)=>new URLSearchParams(window.location.search).get(k);
const firstChallenge=()=>parseChallenge(param('cut'));
const poolLabel=(p:PracticePool)=>practicePools.find(o=>o.value===p)?.label??'';
const active=new Set(activeMovieIds);
/** The curated pool for everyday rules, plus every title with known credits for the star and director scenes. */
function deal(posters:Map<number,string>,pool:PracticePool,seed:string){
 const all=[...posters.keys()].filter(i=>(pool==='mixed'?movies[i].region!=='tv':movies[i].region===pool)&&(active.has(i)||!!creditsOf(movies[i])));
 return buildScenes(poolIndices(pool,'all',i=>posters.has(i)),all,movies,seed);
}
const introMs=(s:DcScene)=>s.kind==='clue'?4200:2000;
const spokenRule=(s:DcScene,clue=0)=>s.kind==='clue'?`${s.lead}. Clue ${clue+1}: ${s.clues[clue]}`:`${s.lead} ${s.rule}.`;

/* ---------- The stage: a canvas that throws posters and takes swipes ---------- */
type Half={sprite:HTMLCanvasElement;poly:Pt[];x:number;y:number;angle:number;vx:number;vy:number;va:number;age:number;bad:boolean};
type Scrap={x:number;y:number;vx:number;vy:number;a:number;va:number;w:number;h:number;color:string;age:number;life:number};
type Pop={text:string;x:number;y:number;age:number;size:number;color:string;life:number};
type Stroke={pts:{x:number;y:number;t:number}[];nth:number;lastCut:number;startX:number;startY:number;startAt:number;down:boolean};
type Hit={id:number;nth:number;clue:number};
type StageProps={scene:DcScene;posters:Map<number,string>;running:boolean;frozen:boolean;isCut:(id:number)=>boolean;onHit:(h:Hit)=>{fits:boolean;label:string;done:boolean}|null;onFall:()=>void;onClue:(n:number)=>void;onEnd:()=>void};

const gravity=1500;
/** A poster with its title underneath, drawn once and reused for every frame and for both halves. */
function makeSprite(img:HTMLImageElement|undefined,title:string,w:number,ph:number,cap:number,dpr:number){
 const c=document.createElement('canvas');c.width=Math.round(w*dpr);c.height=Math.round((ph+cap)*dpr);
 const g=c.getContext('2d');if(!g)return c;
 g.scale(dpr,dpr);const r=w*.08,pad=w*.045;
 g.beginPath();g.roundRect(0,0,w,ph+cap,r);g.clip();g.fillStyle='#fff';g.fillRect(0,0,w,ph+cap);
 g.save();g.beginPath();g.roundRect(pad,pad,w-pad*2,ph-pad,r*.6);g.clip();
 const iw=w-pad*2,ih=ph-pad;
 if(img){const k=Math.max(iw/img.naturalWidth,ih/img.naturalHeight),dw=img.naturalWidth*k,dh=img.naturalHeight*k;g.drawImage(img,pad+(iw-dw)/2,pad+(ih-dh)*.3,dw,dh);}
 else{const bg=g.createLinearGradient(0,0,w,ph);bg.addColorStop(0,'#22d3ee');bg.addColorStop(.5,'#3d63f5');bg.addColorStop(1,'#a855f7');g.fillStyle=bg;g.fillRect(0,0,w,ph);}
 g.restore();
 const size=Math.max(12,w*.092),font=`700 ${size}px Outfit,system-ui,sans-serif`;g.font=font;g.fillStyle='#0b0c14';g.textAlign='center';g.textBaseline='middle';
 const lines:string[]=[];let line='';
 for(const word of title.split(' ')){const next=line?`${line} ${word}`:word;if(line&&g.measureText(next).width>w-pad*2.4){lines.push(line);line=word;}else line=next;}
 lines.push(line);
 if(lines.length>2){lines.length=2;lines[1]+='…';}
 lines.forEach((l,i)=>g.fillText(l,w/2,ph+cap/2+(i-(lines.length-1)/2)*size*1.08,w-pad*2));
 return c;
}

function Stage({scene,posters,running,frozen,isCut,onHit,onFall,onClue,onEnd}:StageProps){
 const canvas=useRef<HTMLCanvasElement>(null),live=useRef({running,frozen,isCut,onHit,onFall,onClue,onEnd});
 useEffect(()=>{live.current={running,frozen,isCut,onHit,onFall,onClue,onEnd};});
 const strokes=useRef(new Map<number,Stroke>()),world=useRef<{swipe:(s:Stroke,a:Pt,b:Pt,tap:boolean)=>void}|null>(null);

 useEffect(()=>{
  const el=canvas.current,ctx=el?.getContext('2d');if(!el||!ctx)return;
  const images=new Map<number,HTMLImageElement>(),sprites=new Map<number,HTMLCanvasElement>();
  let W=0,H=0,cw=0,ph=0,cap=0,dpr=1,clock=0,last=performance.now(),raf=0,ended=false,clue=0,hold=0,shake=0,flash=0,doneAt=-1;
  const halves:Half[]=[],scraps:Scrap[]=[],pops:Pop[]=[],fell=new Set<number>(),gone=new Set<number>();
  const css=getComputedStyle(el),token=(n:string,d:string)=>css.getPropertyValue(n).trim()||d;
  const edge=token('--dc-edge','#22d3ee'),glow=token('--dc-glow','#a855f7'),lime='#c6ff3d',red='#ff4d6d';
  const size=()=>{
   const r=el.getBoundingClientRect();W=r.width;H=r.height;dpr=Math.min(2,window.devicePixelRatio||1);
   el.width=Math.round(W*dpr);el.height=Math.round(H*dpr);
   cw=Math.max(72,Math.min(W/3.7,H*.235,196));ph=cw*1.42;cap=Math.max(32,cw*.27);sprites.clear();
  };
  size();const watch=new ResizeObserver(size);watch.observe(el);
  for(const id of new Set(scene.flights.map(f=>f.id))){
   const slug=posters.get(id);if(!slug)continue;
   const img=new Image();img.onload=()=>{images.set(id,img);sprites.delete(id);};img.src=posterUrl(slug);
  }
  const sprite=(id:number)=>{let s=sprites.get(id);if(!s)sprites.set(id,s=makeSprite(images.get(id),movies[id].title,cw,ph,cap,dpr));return s;};
  const ch=()=>ph+cap;
  const place=(i:number,at=clock)=>{
   const f=scene.flights[i],p=flightAt(f,at-f.at),floor=H+ch()*.62,top=ch()*.5+10;
   const span=Math.min(W-cw*1.1,900);
   return {x:W/2+(p.x-.5)*span,y:floor-p.y/.88*(floor-top),angle:p.angle};
  };
  const up=(i:number)=>inAir(scene.flights[i],clock)&&!gone.has(i);
  const clueNow=()=>{let n=0;for(let i=1;i<scene.clueAt.length;i++)if(clock>=scene.clueAt[i])n=i;return n;};

  function slice(i:number,s:Stroke,a:Pt,b:Pt){
   const id=scene.flights[i].id,now=performance.now();if(live.current.isCut(id))return;
   const c=place(i),nth=now-s.lastCut<420?s.nth+1:1,res=live.current.onHit({id,nth,clue:clueNow()});if(!res)return;
   gone.add(i);const bad=!res.fits;
   const la=toLocal(a,c),lb=toLocal(b,c),dir={x:lb.x-la.x,y:lb.y-la.y},mid={x:Math.max(-cw/2,Math.min(cw/2,(la.x+lb.x)/2)),y:Math.max(-ch()/2,Math.min(ch()/2,(la.y+lb.y)/2))};
   const [p,q]=splitBox(cw,ch(),mid,dir),len=Math.hypot(b.x-a.x,b.y-a.y)||1,nx=-(b.y-a.y)/len,ny=(b.x-a.x)/len;
   const f=scene.flights[i],before=place(i,clock-16),vx=(c.x-before.x)/.016,vy=(c.y-before.y)/.016;
   for(const [poly,side] of [[p,1],[q,-1]] as const)halves.push({sprite:sprite(id),poly,x:c.x,y:c.y,angle:c.angle,vx:vx*.5+(len>1?nx:.6)*side*170,vy:Math.min(vy*.4,40)-190+(len>1?ny:.2)*side*130,va:side*(1.6+Math.abs(f.spin)),age:0,bad});
   const colors=bad?[red,'#7a1228','#fff']:[lime,edge,glow,'#fff'];
   for(let k=0;k<(bad?10:18);k++){const t=Math.random()*Math.PI*2,v=120+Math.random()*420;scraps.push({x:c.x,y:c.y,vx:Math.cos(t)*v,vy:Math.sin(t)*v-160,a:t,va:(Math.random()-.5)*16,w:4+Math.random()*8,h:3+Math.random()*4,color:colors[k%colors.length],age:0,life:.6+Math.random()*.5});}
   const x=Math.max(90,Math.min(W-90,c.x));
   pops.push({text:res.label,x,y:Math.max(40,c.y),age:0,size:bad?Math.min(26,W*.058):30,color:bad?red:lime,life:bad?1.7:.9});
   if(!bad){
    s.nth=nth;s.lastCut=now;hold=nth>1?110:45;
    if(nth>1)pops.push({text:['','','Double','Triple','Quad'][nth]??`${nth} at once`,x:W/2,y:H*.4,age:0,size:Math.min(64,W*.14),color:'#fff',life:1});
   }else{shake=1;flash=1;hold=90;}
   if(res.done)doneAt=clock;
  }
  world.current={swipe(s,a,b,tap){
   if(!live.current.running||ended)return;
   // Newest on top, so a tap cuts the poster you can see.
   for(let i=scene.flights.length-1;i>=0;i--){
    if(!up(i)||doneAt>=0&&scene.kind==='clue')continue;
    const c=place(i),k=scene.flights[i].fits?1.04:.8;
    // Wrong posters have to be hit squarely; a graze never costs a take.
    if(crosses(toLocal(a,c),toLocal(b,c),cw*k,ch()*k)){slice(i,s,a,b);if(tap)return;}
   }
  }};

  function step(dt:number){
   const l=live.current;
   if(hold>0)hold-=dt*1000;
   const pace=hold>0?.12:1;
   if(l.running&&!ended){
    clock+=dt*1000*pace;
    const n=clueNow();if(n!==clue){clue=n;l.onClue(n);}
    for(let i=0;i<scene.flights.length;i++){
     const f=scene.flights[i];
     if(f.fits&&scene.kind!=='clue'&&scene.kind!=='frenzy'&&clock>=f.at+f.air&&!gone.has(i)&&!fell.has(i)&&!l.isCut(f.id)){fell.add(i);pops.push({text:'Missed',x:Math.max(60,Math.min(W-60,place(i,f.at+f.air).x)),y:H-34,age:0,size:20,color:'#fff',life:1});l.onFall();}
    }
    if(clock>=scene.length+250||doneAt>=0&&clock>doneAt+900){ended=true;l.onEnd();}
   }
   const s=dt*pace;
   for(const h of halves){h.age+=s;h.vy+=gravity*s;h.x+=h.vx*s;h.y+=h.vy*s;h.angle+=h.va*s;}
   for(const p of scraps){p.age+=s;p.vy+=900*s;p.vx*=1-1.6*s;p.x+=p.vx*s;p.y+=p.vy*s;p.a+=p.va*s;}
   for(const p of pops)p.age+=dt;
   for(const [list,dead] of [[halves,(h:Half)=>h.y>H+ch()],[scraps,(p:Scrap)=>p.age>p.life],[pops,(p:Pop)=>p.age>p.life]] as [unknown[],(x:never)=>boolean][])for(let i=list.length-1;i>=0;i--)if(dead(list[i] as never))list.splice(i,1);
   shake=Math.max(0,shake-dt*3.2);flash=Math.max(0,flash-dt*3);
  }
  function card(s:HTMLCanvasElement,x:number,y:number,a:number,poly?:Pt[]){
   ctx!.save();ctx!.translate(x,y);ctx!.rotate(a);
   if(poly){ctx!.beginPath();poly.forEach((p,i)=>i?ctx!.lineTo(p.x,p.y):ctx!.moveTo(p.x,p.y));ctx!.closePath();ctx!.clip();}
   ctx!.drawImage(s,-cw/2,-ch()/2,cw,ch());ctx!.restore();
  }
  function draw(now:number){
   const c=ctx!;c.setTransform(dpr,0,0,dpr,0,0);c.clearRect(0,0,W,H);
   if(shake>0)c.translate(Math.sin(now/18)*9*shake,Math.cos(now/23)*6*shake);
   scene.flights.forEach((_,i)=>{
    if(!up(i))return;
    const p=place(i);
    // A soft offset slab reads as a shadow and is far cheaper than a blur.
    c.save();c.translate(p.x+5,p.y+9);c.rotate(p.angle);c.fillStyle='rgba(0,0,0,.4)';c.beginPath();c.roundRect(-cw/2,-ch()/2,cw,ch(),cw*.08);c.fill();c.restore();
    card(sprite(scene.flights[i].id),p.x,p.y,p.angle);
   });
   for(const h of halves){
    card(h.sprite,h.x,h.y,h.angle,h.poly);
    const heat=Math.max(0,1-h.age*2.4);
    c.save();c.translate(h.x,h.y);c.rotate(h.angle);c.beginPath();h.poly.forEach((p,i)=>i?c.lineTo(p.x,p.y):c.moveTo(p.x,p.y));c.closePath();
    if(h.bad){c.fillStyle='rgba(255,38,78,.42)';c.fill();}
    if(heat>0){c.globalAlpha=heat;c.strokeStyle=h.bad?red:'#fff';c.lineWidth=4;c.stroke();}
    c.restore();
   }
   for(const p of scraps){c.save();c.globalAlpha=Math.min(1,(1-p.age/p.life)*2);c.translate(p.x,p.y);c.rotate(p.a);c.fillStyle=p.color;c.fillRect(-p.w/2,-p.h/2,p.w,p.h);c.restore();}
   for(const [key,s] of strokes.current){
    s.pts=s.pts.filter(p=>now-p.t<150);
    if(!s.pts.length&&!s.down){strokes.current.delete(key);continue;}
    if(s.pts.length<2)continue;
    for(const [width,color,alpha] of [[22,glow,.35],[12,edge,.75],[5,'#fff',1]] as const){
     c.fillStyle=color;c.globalAlpha=alpha;c.beginPath();
     const n=s.pts.length,side=(i:number,k:number)=>{const a=s.pts[Math.max(0,i-1)],b=s.pts[Math.min(n-1,i+1)],l=Math.hypot(b.x-a.x,b.y-a.y)||1,w=width*.5*(i/(n-1))*k;return [s.pts[i].x-(b.y-a.y)/l*w,s.pts[i].y+(b.x-a.x)/l*w] as const;};
     c.moveTo(s.pts[0].x,s.pts[0].y);for(let i=1;i<n;i++)c.lineTo(...side(i,1));for(let i=n-1;i>0;i--)c.lineTo(...side(i,-1));c.closePath();c.fill();
     c.beginPath();c.arc(s.pts[n-1].x,s.pts[n-1].y,width*.5,0,7);c.fill();
    }
    c.globalAlpha=1;
   }
   c.textAlign='center';c.textBaseline='middle';c.lineJoin='round';
   for(const p of pops){
    const t=p.age/p.life,k=t<.15?.6+t/.15*.5:1;c.save();c.globalAlpha=Math.min(1,(1-t)*3);c.translate(p.x,p.y-t*44);c.scale(k,k);
    c.font=`900 ${p.size}px Unbounded,"Arial Black",sans-serif`;c.lineWidth=p.size*.28;c.strokeStyle='#0b0c14';c.strokeText(p.text,0,0,W-24);c.fillStyle=p.color;c.fillText(p.text,0,0,W-24);c.restore();
   }
   c.setTransform(dpr,0,0,dpr,0,0);
   if(flash>0){const red=c.createLinearGradient(0,0,0,H);red.addColorStop(0,'rgba(255,38,78,0)');red.addColorStop(1,`rgba(255,38,78,${flash*.5})`);c.fillStyle=red;c.fillRect(0,0,W,H);}
  }
  const frame=(now:number)=>{if(!live.current.frozen)step(Math.min(.05,(now-last)/1000));last=now;draw(now);raf=requestAnimationFrame(frame);};
  raf=requestAnimationFrame(t=>{last=t;frame(t);});
  return()=>{cancelAnimationFrame(raf);watch.disconnect();world.current=null;};
 },[scene,posters]);

 const at=(e:{clientX:number;clientY:number})=>{const r=canvas.current!.getBoundingClientRect();return {x:e.clientX-r.left,y:e.clientY-r.top};};
 function down(e:ReactPointerEvent<HTMLCanvasElement>){
  if(e.button!==0)return;
  e.preventDefault();try{e.currentTarget.setPointerCapture(e.pointerId);}catch{}
  const p=at(e),t=performance.now();strokes.current.set(e.pointerId,{pts:[{...p,t}],nth:0,lastCut:0,startX:p.x,startY:p.y,startAt:t,down:true});
 }
 function move(e:ReactPointerEvent<HTMLCanvasElement>){
  const s=strokes.current.get(e.pointerId);if(!s?.down)return;
  const more=e.nativeEvent.getCoalescedEvents?.()??[];
  for(const ev of more.length?more:[e.nativeEvent]){
   const p=at(ev),from=s.pts[s.pts.length-1]??p;
   s.pts.push({...p,t:performance.now()});
   // A resting finger is not a blade: the stroke has to have travelled before it cuts.
   if(Math.hypot(p.x-s.startX,p.y-s.startY)>14||s.nth)world.current?.swipe(s,from,p,false);
  }
 }
 function lift(e:ReactPointerEvent<HTMLCanvasElement>,cancelled=false){
  const s=strokes.current.get(e.pointerId);if(!s)return;s.down=false;
  const p=at(e);
  // A quick tap on a poster chops it straight across.
  if(!cancelled&&Math.hypot(p.x-s.startX,p.y-s.startY)<=14&&performance.now()-s.startAt<320)world.current?.swipe(s,{x:p.x-1,y:p.y+.4},{x:p.x+1,y:p.y-.4},true);
 }
 return <canvas ref={canvas} className="dc-canvas" aria-hidden="true" onPointerDown={down} onPointerMove={move} onPointerUp={e=>lift(e)} onPointerCancel={e=>lift(e,true)} onContextMenu={e=>e.preventDefault()}/>;
}

/* ---------- The mode ---------- */
type Phase='setup'|'intro'|'play'|'end';
export function DirectorsCutGame({onBack}:{onBack:()=>void}){
 const [posters,setPosters]=useState<Map<number,string>|null>(null),[failed,setFailed]=useState(false),[attempt,setAttempt]=useState(0);
 const [bests,setBests]=useState<DcBests>(readBests),[pool,setPool]=useState<PracticePool>('mixed'),[challenge,setChallenge]=useState(firstChallenge);
 const [still,setStill]=useState(()=>param('still')==='1'||reduced());
 const [phase,setPhase]=useState<Phase>('setup'),[run,setRun]=useState<DcRun|null>(null),[clue,setClue]=useState(0),[paused,setPaused]=useState(false);
 const [isBest,setIsBest]=useState(false),[announce,setAnnounce]=useState(''),[note,setNote]=useState(''),[fallback,setFallback]=useState(''),[clean,setClean]=useState(false);
 const heading=useRef<HTMLHeadingElement>(null),shell=useRef<HTMLDivElement>(null),runRef=useRef<DcRun|null>(null),runId=useRef(''),closing=useRef(false);
 usePrimeJuice();
 const commit=useCallback((r:DcRun)=>{runRef.current=r;setRun(r);},[]);

 useEffect(()=>{
  let on=true;
  fetch(posterSourcesUrl).then(r=>{if(!r.ok)throw new Error('poster list');return r.json();}).then(d=>{if(on)setPosters(posterMap(buildPosterIndex(d as PosterSources),movies,movies.keys()));}).catch(()=>{if(on)setFailed(true);});
  return()=>{on=false;};
 },[attempt]);
 const playing=phase==='intro'||phase==='play',screen=playing?'play':phase;
 useEffect(()=>{window.scrollTo({top:0});if(screen==='play')shell.current?.focus({preventScroll:true});else heading.current?.focus({preventScroll:true});},[screen]);
 // The stage covers the page while it runs, so the page behind must not scroll or take focus.
 useEffect(()=>{
  if(!playing)return;
  const root=document.documentElement,was=root.style.overflow,behind=[...document.querySelectorAll<HTMLElement>('body header, body main')];
  root.style.overflow='hidden';behind.forEach(b=>{b.inert=true;});
  return()=>{root.style.overflow=was;behind.forEach(b=>{b.inert=false;});};
 },[playing]);
 const target=challenge&&run?.seed===challenge.seed&&run.pool===challenge.pool?challenge.target:0;
 const scene=run?.scenes[run.scene];

 const openScene=useCallback((r:DcRun)=>{
  const s=r.scenes[r.scene];closing.current=false;setClue(0);setClean(false);setPhase('intro');playJuice('round');setAnnounce(`Scene ${r.scene+1} of ${r.scenes.length}. ${spokenRule(s)}`);
 },[]);
 function begin(p:PracticePool,seed:string){
  if(!posters)return;
  const r=startCut(p,seed,deal(posters,p,seed),still);runId.current=`cut:${Date.now()}`;
  commit(r);setIsBest(false);setNote('');setFallback('');setPaused(false);openScene(r);
 }
 const home=(q='?cut=1')=>window.history.replaceState(null,'',q);
 function fresh(){setChallenge(null);home();begin(run?.pool??pool,newSeed());}
 function toSetup(){setPhase('setup');runRef.current=null;setRun(null);setChallenge(null);setPaused(false);home();}

 const finish=useCallback((r:DcRun)=>{
  const {bests:next,isBest:best}=saveDcBest(readBests(),r),beat=target>0&&r.points>target;
  writeBests(next);setBests(next);setIsBest(best);setPhase('end');setPaused(false);
  if(best&&r.points>0||beat)juice('best');else playJuice('finish');
  if(r.cuts.length)awardProgress({kind:'cut',id:runId.current,at:Date.now(),hits:dcHits(r),clean:r.clean.filter(Boolean).length,won:dcFinished(r)});
  setAnnounce(`${dcFinished(r)?'That’s a wrap.':'Out of takes.'} ${r.points} points, ${dcHits(r)} posters sliced.${best?' New best!':''}${target?beat?' You beat the challenge!':` The score to beat was ${target}.`:''}`);
 },[target]);
 useEffect(()=>{
  if(phase!=='intro'||paused||!scene)return;
  const t=setTimeout(()=>setPhase('play'),still?0:introMs(scene));return()=>clearTimeout(t);
 },[phase,paused,scene,still]);
 // Fetch the next scene's posters while this one is in the air.
 useEffect(()=>{if(run&&posters&&playing)for(const s of run.scenes.slice(run.scene,run.scene+2))for(const id of new Set(s.flights.map(f=>f.id))){const slug=posters.get(id);if(slug)new Image().src=posterUrl(slug);}},[run?.scene,run?.seed,posters,playing]); // eslint-disable-line react-hooks/exhaustive-deps

 const wrap=useCallback(()=>{
  const r=runRef.current;if(!r||closing.current)return;closing.current=true;
  if(r.over){setTimeout(()=>finish(r),still?900:700);return;}
  const open=r.scenes[r.scene],missed=open.kind!=='frenzy'&&!sceneDone(r),next=wrapScene(missed&&open.kind==='clue'?letFall(r):r),good=next.clean[next.clean.length-1];
  commit({...next,scene:r.scene,over:false});
  if(good&&open.kind!=='clue'){setClean(true);playJuice('streak');vibrate('streak');if(open.kind==='frenzy')launchConfetti({big:false});}
  setTimeout(()=>{if(next.over){runRef.current=next;setRun(next);finish(next);}else{commit(next);openScene(next);}},good?1000:500);
 },[commit,finish,openScene,still]);

 const hit=useCallback((h:Hit)=>{
  const r=runRef.current;if(!r||r.over||closing.current)return null;
  const s=r.scenes[r.scene],next=cutPoster(r,h.id,{nth:h.nth,clue:h.clue});if(next===r)return null;
  const cut=next.cuts[next.cuts.length-1],m=movies[h.id];commit(next);
  // The stage stops with the last take, so the run is closed from here.
  if(next.over)wrap();
  if(cut.fits){playSlice(h.nth);playChain(Math.min(10,next.streak));vibrate('correct');}else{playSlice();playJuice('wrong');vibrate('wrong');}
  const why=cut.fits?'':wrongBecause(s,m);
  setAnnounce(cut.fits?`${m.title}. Plus ${cut.gain}.`:`${m.title} was wrong. ${why}. ${next.takes} ${next.takes===1?'take':'takes'} left.`);
  return {fits:cut.fits,label:cut.fits?`+${cut.gain}`:why,done:next.over||sceneDone(next)};
 },[commit,wrap]);
 const fall=useCallback(()=>{const r=runRef.current;if(r&&r.streak)commit(letFall(r));},[commit]);
 const isCut=useCallback((id:number)=>{const r=runRef.current;return !r||wasCut(r,id);},[]);
 const nextClue=useCallback((n:number)=>{setClue(n);playJuice('clue');const r=runRef.current;if(r)setAnnounce(`Clue ${n+1}: ${r.scenes[r.scene].clues[n]}`);},[]);

 /* Still frames: the same scene laid out as a grid, no clock. */
 const frames=useMemo(()=>scene?[...new Set(scene.flights.map(f=>f.id))]:[],[scene]);
 function pick(id:number){
  const res=hit({id,nth:1,clue});if(!res)return;
  if(res.done)setTimeout(wrap,650);
 }
 const call=()=>{if(scene?.kind==='clue'&&clue<2)nextClue(clue+1);else wrap();};

 useEffect(()=>{
  if(!playing)return;
  const key=(e:KeyboardEvent)=>{
   if(e.repeat||e.metaKey||e.ctrlKey||e.altKey)return;
   if(e.key==='Escape'||e.key==='p'||e.key==='P'){e.preventDefault();setPaused(p=>!p);return;}
   if(still&&!paused&&/^[1-9]$/.test(e.key)){const b=shell.current?.querySelector<HTMLButtonElement>(`[data-frame="${e.key}"]`);if(b){e.preventDefault();b.click();}}
  };
  const hide=()=>{if(document.hidden)setPaused(true);};
  window.addEventListener('keydown',key);document.addEventListener('visibilitychange',hide);
  return()=>{window.removeEventListener('keydown',key);document.removeEventListener('visibilitychange',hide);};
 },[playing,paused,still]);

 async function send(text:string){
  setFallback('');
  try{if(typeof navigator.share==='function'){await navigator.share({text});setNote('Shared.');return;}}
  catch(e){if((e as Error)?.name==='AbortError')return;}
  try{await navigator.clipboard.writeText(text);setNote('Copied. Paste it anywhere.');}
  catch{setFallback(text);setNote('Copy the text below.');}
 }

 const mult=dcMultiplier(run?.streak??0),isClue=scene?.kind==='clue',best=dcBest(bests,run?.pool??pool,run?.still??still);
 const left=run&&scene?fitting(scene).filter(id=>!wasCut(run,id)).length:0;
 const shown=run?run.scenes.slice(0,run.scene+1):[];
 const play=playing&&run&&scene?<div ref={shell} className="dc-play" role="dialog" aria-modal="true" aria-label="Director’s Cut" tabIndex={-1} data-kind={scene.kind} data-phase={phase} data-still={still}>
  <p className="sr-only" role="status" aria-live="polite" aria-atomic="true">{announce}</p>
  <div className="dc-hud">
   <div className="dc-score"><b>{run.points.toLocaleString('en-US')}</b><span>{target?`Beat ${target.toLocaleString('en-US')}`:'Points'}</span></div>
   <div className="dc-mult" data-heat={mult}><b key={mult}>×{mult}</b><span>{run.streak} in a row</span></div>
   <div className="dc-takes" role="img" aria-label={`${run.takes} of ${dcTakes} takes left`}>{Array.from({length:dcTakes},(_,i)=><Heart key={i} size={24} data-on={i<run.takes} aria-hidden="true"/>)}</div>
   <button type="button" className="dc-pause" aria-label="Pause" onClick={()=>setPaused(true)}><Pause size={22} aria-hidden="true"/></button>
   <ol className="dc-reel" aria-label={`Scene ${run.scene+1} of ${run.scenes.length}`}>{run.scenes.map((_,i)=><li key={i} data-state={i<run.clean.length?run.clean[i]?'clean':'done':i===run.scene?'now':'next'}/>)}</ol>
  </div>
  <div className="dc-rule" key={`${run.scene}-${isClue?clue:0}-${phase}`} data-clue={isClue}>
   <span>{isClue?`${scene.lead} · ${dcCluePoints[clue]}`:scene.lead}</span>
   <b>{isClue?scene.clues[clue]:scene.rule}</b>
  </div>
  <div className="dc-stage">
   {still?<div className="dc-frames">
    {phase==='play'&&frames.map((id,i)=>{const c=sceneCuts(run,run.scene).find(x=>x.id===id);return <button type="button" key={`${run.scene}-${id}`} className="dc-frame" data-frame={i+1} data-cut={c?c.fits?'fits':'wrong':undefined} disabled={!!c||run.over} aria-label={`${movies[id].title}${c?c.fits?', cut':`, wrong, ${wrongBecause(scene,movies[id])}`:''}`} onClick={()=>pick(id)}>
     <Cut slug={posters?.get(id)} title={movies[id].title} cut={!!c}/><b>{movies[id].title}</b>{c&&!c.fits&&<em>{wrongBecause(scene,movies[id])}</em>}{i<9&&<kbd aria-hidden="true">{i+1}</kbd>}</button>;})}
   </div>:posters&&<Stage key={`${run.seed}-${run.scene}`} scene={scene} posters={posters} running={phase==='play'&&!paused&&!run.over} frozen={paused} isCut={isCut} onHit={hit} onFall={fall} onClue={nextClue} onEnd={wrap}/>}
   {phase==='intro'&&!still&&<button type="button" className="dc-slate" key={run.scene} data-paused={paused} aria-label={`Start scene ${run.scene+1}. ${spokenRule(scene)}`} onClick={()=>setPhase('play')}>
    <span className="dc-clap" aria-hidden="true"><i/><i/></span>
    <span className="dc-slate-no">Scene {run.scene+1}</span>
    {isClue?<><strong className="dc-slate-clue">{scene.clues[0]}</strong><span>{scene.lead}. New clue every throw.</span></>:<><span>{scene.lead}</span><strong>{scene.rule}</strong></>}
    <small>Tap to start now</small>
   </button>}
   {clean&&<div className="dc-clean" aria-hidden="true"><b>Clean cut</b><span>+{dcCleanBonus}</span></div>}
   {run.over&&run.takes<=0&&<div className="dc-clean" data-bad="true" aria-hidden="true"><b>Out of takes</b></div>}
  </div>
  {still&&<div className="dc-call"><span>{isClue?'One poster fits':`${left} left to cut`}</span><button type="button" onClick={call} disabled={run.over}>{isClue?clue<2?`Next clue · ${dcCluePoints[clue+1]}`:'Skip this one':'Next scene'}</button></div>}
  {paused&&<div className="dc-paused"><div role="group" aria-label="Paused"><h2>Paused</h2><button type="button" className="practice-primary" autoFocus onClick={()=>setPaused(false)}><Play size={20} aria-hidden="true"/>Keep cutting</button><button type="button" className="dc-quiet" onClick={toSetup}>Quit this reel</button></div></div>}
 </div>:null;

 return <section className="practice-area dc-area" aria-label="Director’s Cut">
  <div className="practice-nav"><button type="button" className="text-button" onClick={onBack}>Back to game intro</button>{phase==='end'&&run&&<span className="practice-badge">DIRECTOR’S CUT · {poolLabel(run.pool).toUpperCase()}</span>}</div>
  {play&&createPortal(play,document.body)}

  {phase==='setup'&&<div className="practice-panel dc-setup">
   <div className="dc-intro">
    <div className="dc-intro-copy">
     <h1 id="dc-title" tabIndex={-1} ref={heading}>Director’s <em>Cut</em></h1>
     <p className="practice-lede">The director yells a rule. Posters go flying. Slice the ones that fit and leave the rest alone.</p>
     <ul className="dc-rules">
      <li><b>×4</b>Streaks multiply every cut. Slice two in one swipe for a double.</li>
      <li><b>300</b>Clue scenes hide one right poster. Catch it on the first clue for the most.</li>
      <li><b><Heart size={18} aria-hidden="true"/>{dcTakes}</b>A wrong poster costs a take. Lose all three and it’s over.</li>
     </ul>
    </div>
    <SliceArt/>
   </div>
   {failed&&<p className="dc-error" role="alert">The posters didn’t load. <button type="button" className="text-button" onClick={()=>{setFailed(false);setAttempt(a=>a+1);}}>Try again</button></p>}
   {challenge&&<div className="dc-dare"><strong>Beat {challenge.target.toLocaleString('en-US')} points</strong><p>A friend sent you this reel. Same rules, same posters. {poolLabel(challenge.pool)}.</p></div>}
   {!challenge&&<fieldset className="practice-field"><legend>Pool</legend><div className="practice-choices">{practicePools.map(o=><button type="button" key={o.value} aria-pressed={o.value===pool} onClick={()=>setPool(o.value)}>{o.label}</button>)}</div></fieldset>}
   {!(challenge&&param('still')==='1')&&<fieldset className="practice-field"><legend>Posters</legend><div className="practice-choices"><button type="button" aria-pressed={!still} onClick={()=>setStill(false)}>Flying</button><button type="button" aria-pressed={still} onClick={()=>setStill(true)}>Holding still</button></div></fieldset>}
   <p className="dc-mode-note">{still?'No clock and nothing moves. Tap a poster, or use Tab and the number keys.':`${dcScenes} scenes, about two minutes. Swipe with a finger or drag with a mouse.`}</p>
   <div className="dc-go"><button type="button" className="practice-primary" disabled={!posters} onClick={()=>challenge?begin(challenge.pool,challenge.seed):begin(pool,newSeed())}>{!posters?'Loading posters…':challenge?'Accept the challenge':'Action!'}</button>{challenge?<button type="button" className="text-button" onClick={toSetup}>Play my own reel</button>:best?<span>Your best: <b>{best.toLocaleString('en-US')}</b></span>:null}</div>
  </div>}

  {phase==='end'&&run&&<div className="practice-panel practice-end-panel">
   <p className="sr-only" role="status">{announce}</p>
   <h1 id="dc-title" tabIndex={-1} ref={heading} aria-label={`${run.points} points.`}><CountUp value={run.points}/> <em>points.</em></h1>
   <p className="dc-verdict">{dcFinished(run)?'That’s a wrap.':`Out of takes in scene ${run.scene+1}.`}</p>
   {isBest&&run.points>0&&<p className="practice-newbest"><Trophy size={18} aria-hidden="true"/>New best!</p>}
   {target>0&&<p className="dc-versus" data-won={run.points>target}>{run.points>target?`Challenge beaten by ${(run.points-target).toLocaleString('en-US')} points.`:run.points===target?'Dead heat. Exactly the same score.':`${(target-run.points).toLocaleString('en-US')} points short of ${target.toLocaleString('en-US')}.`}</p>}
   <div className="practice-stats"><div><b>{dcHits(run)}</b><span>Posters sliced</span></div><div><b>{run.bestStreak}</b><span>Best streak</span></div><div><b>{best.toLocaleString('en-US')}</b><span>Personal best</span></div></div>
   <div className="practice-actions">
    <button type="button" className="practice-primary" onClick={fresh}><RotateCcw size={18} aria-hidden="true"/>New reel</button>
    <button type="button" className="practice-share" onClick={()=>void send(dcShareText(run))}><Link2 size={18} aria-hidden="true"/>Challenge a friend</button>
    <button type="button" className="text-button" onClick={toSetup}>Change setup</button>
   </div>
   <p className="practice-share-note" role="status">{note||'Your link throws the same posters in the same order, with your score to beat.'}</p>
   {fallback&&<textarea className="practice-share-text" readOnly rows={4} aria-label="Result text to copy" value={fallback} onFocus={e=>e.currentTarget.select()}/>}
   <h2 className="dc-sub">The cutting room floor</h2>
   <ol className="dc-floor">{shown.map((s,i)=>{
    const cuts=sceneCuts(run,i),ids=[...new Set([...(s.kind==='frenzy'?[]:fitting(s)),...cuts.map(c=>c.id)])];
    return <li key={i}><p><span>{i+1}</span><b>{s.kind==='clue'?movies[fitting(s)[0]].title:s.rule}</b>{s.kind==='clue'&&<small>Clue scene</small>}</p>
     <ul>{ids.map(id=>{const c=cuts.find(x=>x.id===id),state=c?c.fits?'fits':'wrong':'missed';return <li key={id} data-state={state}><Cut slug={posters?.get(id)} title={movies[id].title} cut={!!c}/><span className="dc-mark" aria-hidden="true">{state==='fits'?<Check size={14}/>:state==='wrong'?<X size={14}/>:null}</span><span className="dc-name">{movies[id].title}</span><small>{state==='fits'?`+${c?.gain}`:state==='wrong'?wrongBecause(s,movies[id]):'Missed'}</small></li>;})}</ul></li>;})}</ol>
   <ShareCardButton data={dcCardData(run,isBest)}/>
  </div>}
 </section>;
}

/** A poster that can come apart along the diagonal. */
function Cut({slug,title,cut}:{slug:string|undefined;title:string;cut:boolean}){
 return <span className="dc-cut" data-cut={cut}><span><Art slug={slug} title={title} className="dc-art"/></span>{cut&&<span aria-hidden="true"><Art slug={slug} title={title} className="dc-art"/></span>}</span>;
}
/** Decoration for the setup panel and the landing tile: three posters and one long swipe through them. */
function SliceArt(){
 return <span className="dc-slices" aria-hidden="true">{['jaws','titanic','pathaan'].map((s,i)=><i key={s} style={{'--p':`url(${posterUrl(s)})`,'--i':i} as CSSProperties}><u/><u/></i>)}<s/></span>;
}
export function DirectorsCutHomeLink({onOpen}:{onOpen:()=>void}){
 return <a href="?cut=1" className="rw-tile dc-tile" onClick={e=>{if(e.defaultPrevented||e.button!==0||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;e.preventDefault();onOpen();}}>
  <span className="rw-tile-copy"><small><Clapperboard size={15} aria-hidden="true"/>New: swipe to slice</small><strong>Director’s Cut</strong><span>Posters fly. A rule drops. Slice only the ones that fit.</span></span>
  <SliceArt/>
 </a>;
}
