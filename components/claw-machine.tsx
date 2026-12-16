'use client';
import {useCallback,useEffect,useRef,useState,type CSSProperties,type PointerEvent as ReactPointerEvent,type RefObject} from 'react';
import {createPortal} from 'react-dom';
import {ArrowDownToLine,Link2,Pause,Play,RotateCcw,Trophy,Vibrate} from 'lucide-react';
import {Art} from '@/components/cap-game';
import {CountUp,usePrimeJuice} from '@/components/juice';
import {ShareCardButton} from '@/components/share-card-button';
import {cwBest,cwCardData,cwCoins,cwEmptied,cwHits,cwMachines,cwMultiplier,cwOrders,cwPerfect,cwPerMachine,cwPoints,cwShareText,cwStorageKey,dealClaw,grabClaw,isGold,machineOf,missClaw,parseCwBests,pitAt,saveCwBest,startClaw,type CwBests,type CwMachine,type CwRun} from '@/lib/claw';
import {addBall,ballR,clawMin,kick,pitStep,pitW,push,reachable,stepPit,under,type Ball,type Pit} from '@/lib/claw-physics';
import {launchConfetti} from '@/lib/confetti';
import {movies} from '@/lib/game';
import {juice,vibrate} from '@/lib/juice';
import {playChain,playClaw,playJuice} from '@/lib/juice-sound';
import {buildPosterIndex,posterMap,posterSourcesUrl,posterUrl,type PosterSources} from '@/lib/poster-peek';
import {poolIndices,practicePools,type PracticePool} from '@/lib/practice';
import {awardProgress} from '@/lib/progression-store';
import {newSeed,parseChallenge} from '@/lib/rewind';

const reduced=()=>!!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const readBests=()=>{try{return parseCwBests(localStorage.getItem(cwStorageKey));}catch{return {};}};
const writeBests=(bests:CwBests)=>{try{localStorage.setItem(cwStorageKey,JSON.stringify({bests}));}catch{}};
const param=(k:string)=>new URLSearchParams(window.location.search).get(k);
const firstChallenge=()=>parseChallenge(param('claw'));
const poolLabel=(p:PracticePool)=>practicePools.find(o=>o.value===p)?.label??'';
const num=(n:number)=>n.toLocaleString('en-US');
const clamp=(n:number,a:number,b:number)=>Math.max(a,Math.min(b,n));

/* ---------- The cabinet: a canvas with a pile of capsules and a claw on a cable ---------- */
type Aim={id:number;solid:boolean}|null;
type Said={ok:boolean;text:string};
type Rig={aim:(x:number)=>void;drive:(v:number)=>void;drop:()=>void;shake:()=>void;nextClue:()=>void};
type StageProps={pit:number[];target:number;order:number;wrong:number[];gold:(id:number)=>boolean;machine:CwMachine;posters:Map<number,string>;running:boolean;frozen:boolean;rigRef:RefObject<Rig|null>;fuseRef:RefObject<HTMLElement|null>;onAim:(a:Aim)=>void;onGrab:(id:number,clue:number)=>Said;onClue:(n:number)=>void;onTimeout:()=>void;onTilt:(on:boolean)=>void};
type Pop={text:string;x:number;y:number;age:number;life:number;size:number;color:string};
type Prize={id:number;x:number;y:number;age:number;text:string;lost:boolean;color:string};

const restY=74,shells=['#22d3ee','#ff4fa0','#a855f7','#3ddc97','#ff7a45','#4f7bff'],goldShell='#ffc93c';
const prizeLife=1.15;

/** A capsule with its poster inside, drawn once and reused for every frame. */
function makeCapsule(img:HTMLImageElement|undefined,title:string,shell:string,gold:boolean,px:number){
 const c=document.createElement('canvas'),size=Math.ceil(px*2);c.width=c.height=size;
 const g=c.getContext('2d');if(!g)return c;
 const r=px;g.translate(size/2,size/2);
 g.beginPath();g.arc(0,0,r*.985,0,7);g.fillStyle=gold?goldShell:'#fff';g.fill();
 g.save();g.beginPath();g.arc(0,0,r*.9,0,7);g.clip();
 if(img){const k=r*1.8/img.naturalWidth,h=img.naturalHeight*k;g.drawImage(img,-r*.9,-r*.9-(h-r*1.8)*.3,r*1.8,h);}
 else{g.fillStyle='#23263a';g.fillRect(-r,-r,r*2,r*2);g.fillStyle='#fff';g.font=`700 ${r*.3}px Outfit,system-ui,sans-serif`;g.textAlign='center';title.split(' ').slice(0,3).forEach((w,i,a)=>g.fillText(w,0,(i-(a.length-1)/2)*r*.34,r*1.6));}
 // The lower half of the shell is coloured plastic.
 g.globalAlpha=.86;g.fillStyle=gold?goldShell:shell;g.beginPath();g.moveTo(-r,r*.5);g.quadraticCurveTo(0,r*.72,r,r*.5);g.lineTo(r,r);g.lineTo(-r,r);g.fill();
 g.globalAlpha=1;g.strokeStyle='rgba(255,255,255,.9)';g.lineWidth=r*.05;g.beginPath();g.moveTo(-r,r*.5);g.quadraticCurveTo(0,r*.72,r,r*.5);g.stroke();
 const dim=g.createRadialGradient(-r*.25,-r*.3,r*.3,0,0,r);dim.addColorStop(0,'rgba(0,0,0,0)');dim.addColorStop(1,'rgba(0,0,12,.4)');g.fillStyle=dim;g.fillRect(-r,-r,r*2,r*2);
 g.restore();
 g.strokeStyle='rgba(255,255,255,.75)';g.lineCap='round';g.lineWidth=r*.1;g.beginPath();g.arc(0,0,r*.76,Math.PI*1.1,Math.PI*1.34);g.stroke();
 g.beginPath();g.arc(0,0,r*.76,Math.PI*1.42,Math.PI*1.45);g.stroke();
 return c;
}

function Stage(props:StageProps){
 const {posters,rigRef,fuseRef}=props,canvas=useRef<HTMLCanvasElement>(null),live=useRef(props);
 useEffect(()=>{live.current=props;});
 useEffect(()=>{
  const el=canvas.current,ctx=el?.getContext('2d');if(!el||!ctx)return;
  const c=ctx,images=new Map<number,HTMLImageElement>(),sprites=new Map<string,HTMLCanvasElement>();
  const pit:Pit={h:pitW,balls:[]},pops:Pop[]=[];
  let W=0,H=0,s=1,dpr=1,raf=0,last=performance.now(),left=0,clock=0;
  let x=pitW/2,v=0,goal=pitW/2,drive=0,swing=0,sv=0,y=restY,open=1;
  let move:'aim'|'down'|'close'|'up'='aim',wait=0,held:Ball|null=null,slips=false,from=0,dropClue=0,queued=false;
  let order=-1,elapsed=0,clue=0,settled=false,prize:Prize|null=null,stuck=0,jolt=0,tilt=0,tag:{id:number;till:number}|null=null;
  let aimed='',shakes:number[]=[];
  const css=getComputedStyle(el),token=(n:string,d:string)=>css.getPropertyValue(n).trim()||d;
  const edge=token('--cw-edge','#22d3ee'),glow=token('--cw-glow','#a855f7'),yes='#c6ff3d',no='#ff4d6d',amber='#ffb02e';
  const size=()=>{
   const r=el.getBoundingClientRect();if(!r.width)return;
   W=r.width;H=r.height;dpr=Math.min(2,window.devicePixelRatio||1);el.width=Math.round(W*dpr);el.height=Math.round(H*dpr);
   s=W/pitW;pit.h=Math.max(330,H/s);s=Math.min(s,H/pit.h);sprites.clear();
  };
  size();const watch=new ResizeObserver(size);watch.observe(el);
  const load=(id:number)=>{const slug=posters.get(id);if(!slug||images.has(id))return;const img=new Image();img.onload=()=>{images.set(id,img);sprites.clear();};img.src=posterUrl(slug);};
  const sprite=(id:number)=>{const gold=live.current.gold(id),k=`${id}${gold}`;let b=sprites.get(k);if(!b)sprites.set(k,b=makeCapsule(images.get(id),movies[id].title,shells[id%shells.length],gold,ballR*s*dpr));return b;};
  const pop=(text:string,color:string,px=x+swing,py=y+70,big=24,life=1.1)=>pops.push({text,x:clamp(px,90,pitW-90),y:py,age:0,life,size:big,color});
  const speed=()=>live.current.machine.twist==='over'?1.5:1;
  const free=()=>live.current.running&&!settled&&move==='aim'&&tilt<=0;

  /* The pile follows the pit list: what is new drops in from the top, what is gone leaves. */
  function sync(){
   const l=live.current,want=new Set(l.pit);
   for(let i=pit.balls.length-1;i>=0;i--)if(!want.has(pit.balls[i].id))pit.balls.splice(i,1);
   let n=0;
   for(const id of l.pit){load(id);if(held?.id===id||prize?.id===id||pit.balls.some(b=>b.id===id))continue;addBall(pit,id,ballR+Math.random()*(pitW-ballR*2),-ballR-n*62);n++;}
   if(order!==l.order){order=l.order;elapsed=0;clue=0;settled=false;prize=null;stuck=0;queued=false;}
  }
  function finish(id:number,px:number,py:number,text:string,lost:boolean){
   settled=true;queued=false;prize={id,x:px,y:py,age:0,text,lost,color:lost?no:yes};
  }
  function drop(){
   if(!free())return;
   move='down';v=0;sv=0;queued=false;dropClue=clue;playClaw('down');
  }
  const stir=(power=1)=>{
   const ids=pit.balls.map(b=>b.id),t=live.current.target,more=ids.filter(i=>i!==t).sort(()=>Math.random()-.5).slice(0,2);
   kick(pit,Math.random,power,[t,...more]);jolt=1;
  };
  rigRef.current={
   aim(px){goal=clamp(px,clawMin,pitW-clawMin);drive=0;},
   drive(n){if(drive&&!n)goal=x;drive=n;},
   drop,
   shake(){
    if(!free())return;
    const now=performance.now();shakes=[...shakes.filter(t=>now-t<5000),now];
    if(shakes.length>=4){shakes=[];tilt=2.4;pop('TILT',no,pitW/2,pit.h*.42,64,2.2);live.current.onTilt(true);playJuice('wrong');vibrate('wrong');return;}
    stir();playClaw('shake');vibrate('streak');
   },
   nextClue(){if(free()&&clue<2)elapsed=(clue+1)*live.current.machine.clue;},
  };

  function step(dt:number){
   const l=live.current,twist=l.machine.twist,k=speed();sync();clock+=dt;
   // The fuse: three clues, then the capsule is gone. A claw that is already on its way gets to finish.
   if(l.running&&!settled&&order>=0&&!(move==='up'&&held)){
    elapsed+=dt*1000;
    const n=Math.min(2,Math.floor(elapsed/l.machine.clue));if(n>clue){clue=n;l.onClue(n);}
    if(elapsed>=l.machine.clue*3&&move==='aim'){
     const b=pit.balls.find(q=>q.id===l.target);
     l.onTimeout();finish(l.target,b?.x??pitW/2,b?.y??pit.h*.6,'Got away',true);
     if(b)pit.balls.splice(pit.balls.indexOf(b),1);
    }
   }
   if(fuseRef.current)fuseRef.current.style.transform=`scaleX(${clamp(1-(elapsed-clue*l.machine.clue)/l.machine.clue,0,1)})`;
   // The carriage chases the pointer and the claw swings behind it.
   if(move==='aim'){
    if(drive)goal=clamp(x+drive*70,clawMin,pitW-clawMin);
    const want=tilt>0?0:clamp((goal-x)*9,-520*k,520*k),before=v;v+=(want-v)*Math.min(1,dt*24);x+=v*dt;
    const pull=twist==='boat'?Math.sin(clock*1.5)*900:0;
    sv+=(-(v-before)/dt*.34-swing*70-sv*(twist==='over'?3:5)+pull)*dt;swing=clamp(swing+sv*dt,-38,38);
    open=Math.min(1,open+dt*5);
    if(queued&&Math.abs(goal-x)<3)drop();
   }
   const tip=clamp(x+swing,clawMin,pitW-clawMin);
   if(move==='down'){
    y+=620*k*dt;const hit=under(pit.balls,tip);
    if(hit&&y>=hit.y||y>=pit.h-46){
     move='close';wait=.15;from=y;const b=hit&&y>=hit.y?pit.balls.find(q=>q.id===hit.id):undefined;
     if(b&&hit){held=b;slips=Math.abs(hit.off)>l.machine.grip;pit.balls.splice(pit.balls.indexOf(b),1);}
     playClaw('close');
    }
   }else if(move==='close'){
    wait-=dt;open=Math.max(held?.35:0,open-dt*7);if(wait<=0)move='up';
   }else if(move==='up'){
    y-=(held?430:640)*k*dt;
    if(held&&slips&&from-y>58){
     const b=held;held=null;pit.balls.push(b);b.px=b.x;b.py=b.y;push(b,(tip>b.x?-1:1)*150,-60);pop('Slipped',amber);playClaw('slip');open=1;
    }
    if(y<=restY){
     y=restY;move='aim';
     if(held){
      const b=held,res=l.onGrab(b.id,dropClue);held=null;open=1;
      if(res.ok)finish(b.id,b.x,b.y,res.text,false);
      else{
       pit.balls.push(b);b.px=b.x;b.py=b.y;push(b,(Math.random()-.5)*240,40);pop(res.text,no,pitW/2,y+96,26,1.3);jolt=.8;
       // A wrong grab opens the next clue.
       if(clue<2)elapsed=(clue+1)*l.machine.clue;
      }
     }
    }
   }
   if(held){const dx=tip-held.x;held.x+=dx*Math.min(1,dt*18);held.y=y+ballR-5;held.a=clamp(dx*.02,-.4,.4)+Math.sin(clock*22)*(slips?.09:.02);}
   const lean=twist==='boat'&&l.running?Math.sin(clock*1.5)*.34:0;
   left+=dt;while(left>=pitStep){stepPit(pit,lean);left-=pitStep;}
   // A capsule nobody could reach is the machine's fault, so the fans blow the pile about.
   if(l.running&&!settled&&move==='aim'&&pit.balls.every(b=>b.y>0)){stuck=reachable(pit.balls,l.target,l.machine.grip)?0:stuck+dt;if(stuck>1.1){stuck=0;stir(.9);playClaw('shake');}}
   if(tilt>0){tilt-=dt;if(tilt<=0)l.onTilt(false);}
   jolt=Math.max(0,jolt-dt*2.6);
   for(const p of pops)p.age+=dt;for(let i=pops.length-1;i>=0;i--)if(pops[i].age>pops[i].life)pops.splice(i,1);
   if(prize)prize.age+=dt;
   const at=move==='aim'&&!settled?under(pit.balls,tip):null,solid=!!at&&Math.abs(at.off)<=l.machine.grip,key=move!=='aim'?aimed:at?`${at.id}${solid}`:'';
   if(key!==aimed){aimed=key;l.onAim(at?{id:at.id,solid}:null);}
  }

  function label(text:string,px:number,py:number,fill:string,ink:string,big=15){
   c.font=`700 ${big}px Outfit,system-ui,sans-serif`;const w=Math.min(pitW-20,c.measureText(text).width+20),lx=clamp(px,w/2+6,pitW-w/2-6);
   c.fillStyle=fill;c.beginPath();c.roundRect(lx-w/2,py-big*.85,w,big*1.7,big*.6);c.fill();c.fillStyle=ink;c.textAlign='center';c.textBaseline='middle';c.fillText(text,lx,py+1,w-14);
  }
  function capsule(b:Ball,ring?:string){
   const q=sprite(b.id),gone=live.current.wrong.includes(b.id);
   c.save();c.translate(b.x,b.y);c.rotate(b.a);c.drawImage(q,-ballR,-ballR,ballR*2,ballR*2);
   if(gone){c.fillStyle='rgba(12,8,20,.72)';c.beginPath();c.arc(0,0,ballR,0,7);c.fill();c.strokeStyle=no;c.lineWidth=6;c.lineCap='round';c.beginPath();c.moveTo(-13,-13);c.lineTo(13,13);c.moveTo(13,-13);c.lineTo(-13,13);c.stroke();}
   else if(live.current.gold(b.id)){const t=(clock*.7+b.id*.37)%1,a=b.id+Math.floor(clock*.7+b.id*.37)*2.4;c.fillStyle='#fff';c.globalAlpha=Math.sin(t*Math.PI);c.translate(Math.cos(a)*ballR*.8,Math.sin(a)*ballR*.8);const z=7*Math.sin(t*Math.PI);c.beginPath();for(let i=0;i<8;i++){const m=i%2?z*.28:z,u=i*Math.PI/4;c.lineTo(Math.cos(u)*m,Math.sin(u)*m);}c.fill();}
   c.restore();
   if(ring){c.strokeStyle=ring;c.lineWidth=4;c.beginPath();c.arc(b.x,b.y,ballR+2,0,7);c.stroke();}
  }
  function claw(){
   const tip=clamp(x+swing,clawMin,pitW-clawMin),chrome=c.createLinearGradient(tip-20,0,tip+20,0);chrome.addColorStop(0,'#7d86a3');chrome.addColorStop(.35,'#f7f9ff');chrome.addColorStop(.7,'#a9b2cc');chrome.addColorStop(1,'#5a6280');
   c.fillStyle='rgba(255,255,255,.16)';c.fillRect(0,9,pitW,5);
   c.strokeStyle='#cfd6ea';c.lineWidth=3;c.beginPath();c.moveTo(x,16);c.quadraticCurveTo(x+swing*.2,y*.5,tip,y-24);c.stroke();
   c.fillStyle='#e9edf9';c.beginPath();c.roundRect(x-22,4,44,15,5);c.fill();c.fillStyle=edge;c.fillRect(x-14,9,28,4);
   const prong=(dir:number)=>{
    const out=24+open*25,end=dir*(14+open*27);
    c.strokeStyle=chrome;c.lineWidth=7;c.lineCap='round';c.lineJoin='round';c.beginPath();c.moveTo(tip+dir*7,y-6);c.lineTo(tip+dir*out,y+16);c.lineTo(tip+dir*(out+2),y+34);c.lineTo(tip+end,y+50);c.stroke();
    c.fillStyle=edge;c.beginPath();c.arc(tip+dir*out,y+16,4,0,7);c.fill();
   };
   prong(-1);prong(1);
   c.fillStyle=chrome;c.beginPath();c.roundRect(tip-17,y-26,34,24,[12,12,6,6]);c.fill();c.fillStyle=glow;c.beginPath();c.roundRect(tip-11,y-12,22,5,2.5);c.fill();
  }
  function draw(now:number){
   const l=live.current,ox=(W-pitW*s)/2;c.setTransform(dpr,0,0,dpr,0,0);c.clearRect(0,0,W,H);
   c.translate(ox+(jolt>0?Math.sin(now/17)*8*jolt:0),jolt>0?Math.cos(now/21)*5*jolt:0);c.scale(s,s);
   const tip=clamp(x+swing,clawMin,pitW-clawMin),at=move==='aim'&&!settled?under(pit.balls,tip):null,dark=l.machine.twist==='dark';
   // Where the claw will land.
   if(l.running&&at){const g=c.createLinearGradient(0,y+40,0,at.y);g.addColorStop(0,'rgba(255,255,255,.3)');g.addColorStop(1,'rgba(255,255,255,0)');c.fillStyle=g;c.beginPath();c.moveTo(tip-5,y+30);c.lineTo(tip+5,y+30);c.lineTo(tip+14,at.y);c.lineTo(tip-14,at.y);c.fill();}
   for(const b of pit.balls)capsule(b,at?.id===b.id&&l.running&&!l.wrong.includes(b.id)?Math.abs(at.off)<=l.machine.grip?yes:amber:undefined);
   if(dark&&!settled){
    const cy=Math.min(pit.h-60,Math.max(y+60,(at?.y??pit.h-80)+26)),g=c.createRadialGradient(tip,cy,46,tip,cy,118);g.addColorStop(0,'rgba(3,3,10,0)');g.addColorStop(1,'rgba(3,3,10,.965)');c.fillStyle=g;c.fillRect(-60,-20,pitW+120,pit.h+40);
   }
   if(held)capsule(held);
   claw();
   if(tag&&now<tag.till){const b=pit.balls.find(q=>q.id===tag!.id);if(b)label(movies[b.id].title,b.x,b.y-ballR-14,'#fff','#0b0c14');}
   if(prize){
    const p=prize,t=Math.min(1,p.age/.34),e=1-Math.pow(1-t,3),ph=Math.min(pit.h*.56,270),pw=ph/1.5,px=p.x+(pitW/2-p.x)*e,py=p.y+(pit.h*.44-p.y)*e,k=(.24+.76*e)*(t<1?1:1+Math.sin(Math.min(1,(p.age-.34)/.2)*Math.PI)*.05),img=images.get(p.id);
    c.fillStyle=`rgba(5,5,14,${.66*e})`;c.fillRect(-60,-20,pitW+120,pit.h+60);
    if(!p.lost){c.save();c.translate(px,py);c.rotate(p.age*.5);c.globalAlpha=e*.34;for(let i=0;i<12;i++){c.rotate(Math.PI/6);c.fillStyle=i%2?edge:glow;c.beginPath();c.moveTo(0,0);c.lineTo(-30,-420);c.lineTo(30,-420);c.fill();}c.restore();}
    // The shell springs apart.
    if(!p.lost&&p.age<.8)for(const d of [-1,1]){c.save();c.translate(px+d*p.age*300,py-p.age*170+p.age*p.age*560);c.rotate(d*p.age*7);c.fillStyle=l.gold(p.id)?goldShell:shells[p.id%shells.length];c.beginPath();c.arc(0,0,ballR,d>0?-Math.PI/2:Math.PI/2,d>0?Math.PI/2:Math.PI*1.5);c.fill();c.restore();}
    c.save();c.translate(px,py);c.rotate((1-e)*-.5+(p.lost?-.05:.03));c.scale(k,k);c.fillStyle=p.lost?'#8b8fa3':'#fff';c.beginPath();c.roundRect(-pw/2-6,-ph/2-6,pw+12,ph+12,14);c.fill();
    c.beginPath();c.roundRect(-pw/2,-ph/2,pw,ph,9);c.clip();if(img)c.drawImage(img,-pw/2,-ph/2,pw,ph);if(p.lost){c.fillStyle='rgba(20,10,30,.5)';c.fillRect(-pw/2,-ph/2,pw,ph);}c.restore();
    if(p.age>.16){
     label(movies[p.id].title,pitW/2,py+ph/2+26,'#fff','#0b0c14',19);
     c.font='900 44px Unbounded,"Arial Black",sans-serif';c.textAlign='center';c.textBaseline='middle';c.lineJoin='round';c.lineWidth=12;c.strokeStyle='#0b0c14';const u=Math.min(1,(p.age-.16)/.14);
     c.save();c.translate(pitW/2,py+ph/2-26);c.rotate(-.06);c.scale(1.6-.6*u,1.6-.6*u);c.globalAlpha=u;c.strokeText(p.text,0,0,pitW-30);c.fillStyle=p.color;c.fillText(p.text,0,0,pitW-30);c.restore();
    }
   }
   c.textAlign='center';c.textBaseline='middle';c.lineJoin='round';
   for(const p of pops){const t=p.age/p.life,k=t<.15?.6+t/.15*.4:1;c.save();c.globalAlpha=Math.min(1,(1-t)*3);c.translate(p.x,p.y-t*20);c.scale(k,k);c.font=`900 ${p.size}px Unbounded,"Arial Black",sans-serif`;c.lineWidth=p.size*.3;c.strokeStyle='#0b0c14';c.strokeText(p.text,0,0,pitW-20);c.fillStyle=p.color;c.fillText(p.text,0,0,pitW-20);c.restore();}
  }
  const frame=(now:number)=>{if(!live.current.frozen)step(Math.min(.05,Math.max(.001,(now-last)/1000)));last=now;draw(now);raf=requestAnimationFrame(frame);};
  raf=requestAnimationFrame(t=>{last=t;frame(t);});
  // Pointer: a finger drags the claw, a mouse steers it by hovering and drops with a click.
  const toPit=(e:PointerEvent)=>{const r=el.getBoundingClientRect();return {x:(e.clientX-r.left-(W-pitW*s)/2)/s,y:(e.clientY-r.top)/s};};
  const name=(p:{x:number;y:number})=>{if(live.current.machine.twist==='dark')return;const b=pit.balls.find(q=>Math.hypot(q.x-p.x,q.y-p.y)<ballR);if(b)tag={id:b.id,till:performance.now()+1400};};
  const down=(e:PointerEvent)=>{if(e.button)return;e.preventDefault();try{el.setPointerCapture(e.pointerId);}catch{}const p=toPit(e);rigRef.current?.aim(p.x);if(e.pointerType==='mouse'){if(free())queued=true;}else name(p);};
  const moved=(e:PointerEvent)=>{if(queued||e.pointerType!=='mouse'&&!e.buttons)return;const p=toPit(e);rigRef.current?.aim(p.x);if(e.pointerType==='mouse')name(p);};
  const menu=(e:Event)=>e.preventDefault();
  el.addEventListener('pointerdown',down);el.addEventListener('pointermove',moved);el.addEventListener('contextmenu',menu);
  return()=>{cancelAnimationFrame(raf);watch.disconnect();rigRef.current=null;el.removeEventListener('pointerdown',down);el.removeEventListener('pointermove',moved);el.removeEventListener('contextmenu',menu);};
 },[posters,rigRef,fuseRef]);
 return <canvas ref={canvas} className="cw-canvas" aria-hidden="true"/>;
}

/** The stick leans with your thumb and steers the claw. Arrow keys do the same job, so it stays out of the tab order. */
function Stick({onDrive}:{onDrive:(v:number)=>void}){
 const [lean,setLean]=useState(0),start=useRef<number|null>(null);
 const set=(v:number)=>{setLean(v);onDrive(v);};
 const move=(e:ReactPointerEvent)=>{if(start.current===null)return;const d=clamp((e.clientX-start.current)/30,-1,1);set(Math.abs(d)<.14?0:d);};
 const end=()=>{if(start.current===null)return;start.current=null;set(0);};
 return <span className="cw-stick" aria-hidden="true" data-on={lean!==0} style={{'--lean':lean} as CSSProperties} onPointerDown={e=>{e.preventDefault();try{e.currentTarget.setPointerCapture(e.pointerId);}catch{}const r=e.currentTarget.getBoundingClientRect();start.current=r.left+r.width/2;move(e);}} onPointerMove={move} onPointerUp={end} onPointerCancel={end}><i/><b/></span>;
}

/* ---------- The mode ---------- */
type Phase='setup'|'banner'|'play'|'end';
export function ClawMachineGame({onBack}:{onBack:()=>void}){
 const [posters,setPosters]=useState<Map<number,string>|null>(null),[failed,setFailed]=useState(false),[attempt,setAttempt]=useState(0);
 const [bests,setBests]=useState<CwBests>(readBests),[pool,setPool]=useState<PracticePool>('mixed'),[challenge,setChallenge]=useState(firstChallenge);
 const [still,setStill]=useState(()=>param('still')==='1'||reduced());
 const [phase,setPhase]=useState<Phase>('setup'),[run,setRun]=useState<CwRun|null>(null),[clue,setClue]=useState(0),[peek,setPeek]=useState<number|null>(null),[paused,setPaused]=useState(false);
 const [aim,setAim]=useState<Aim>(null),[tilted,setTilted]=useState(false),[flash,setFlash]=useState<{text:string;good:boolean;done:boolean}|null>(null);
 const [isBest,setIsBest]=useState(false),[announce,setAnnounce]=useState(''),[note,setNote]=useState(''),[fallback,setFallback]=useState('');
 const heading=useRef<HTMLHeadingElement>(null),shell=useRef<HTMLDivElement>(null),runRef=useRef<CwRun|null>(null),runId=useRef(''),closing=useRef(false),rig=useRef<Rig|null>(null),fuse=useRef<HTMLElement|null>(null);
 usePrimeJuice();
 const commit=useCallback((r:CwRun)=>{runRef.current=r;setRun(r);},[]);

 useEffect(()=>{
  let on=true;
  fetch(posterSourcesUrl).then(r=>{if(!r.ok)throw new Error('poster list');return r.json();}).then(d=>{if(on)setPosters(posterMap(buildPosterIndex(d as PosterSources),movies,movies.keys()));}).catch(()=>{if(on)setFailed(true);});
  return()=>{on=false;};
 },[attempt]);
 const playing=phase==='banner'||phase==='play',screen=playing?'play':phase;
 useEffect(()=>{window.scrollTo({top:0});if(screen==='play')shell.current?.focus({preventScroll:true});else heading.current?.focus({preventScroll:true});},[screen]);
 // The cabinet covers the page while it runs, so the page behind must not scroll or take focus.
 useEffect(()=>{
  if(!playing)return;
  const root=document.documentElement,was=root.style.overflow,behind=[...document.querySelectorAll<HTMLElement>('body header, body main')];
  root.style.overflow='hidden';behind.forEach(b=>{b.inert=true;});
  return()=>{root.style.overflow=was;behind.forEach(b=>{b.inert=false;});};
 },[playing]);
 const target=challenge&&run?.seed===challenge.seed&&run.pool===challenge.pool?challenge.target:0;
 const order=run?.deal.orders[Math.min(run.order,run.deal.orders.length-1)],machine=cwMachines[machineOf(run?.order??0)];

 const openOrder=useCallback((r:CwRun,first=false)=>{
  const fresh=first||r.order%cwPerMachine===0,m=cwMachines[machineOf(r.order)];closing.current=false;setClue(0);setPeek(null);setFlash(null);
  if(fresh&&!r.still){setPhase('banner');playJuice('round');}else{setPhase('play');playJuice('clue');}
  setAnnounce(`${fresh?r.still?`Machine ${machineOf(r.order)+1}. `:`${m.name}. ${m.rule} `:''}Clue 1: ${r.deal.orders[r.order].clues[0]}`);
 },[]);
 function begin(p:PracticePool,seed:string){
  if(!posters)return;
  const r=startClaw(p,seed,dealClaw(poolIndices(p,'all',i=>posters.has(i)),movies,seed),still);if(r.over)return;
  runId.current=`claw:${Date.now()}`;commit(r);setIsBest(false);setNote('');setFallback('');setPaused(false);setAim(null);setTilted(false);openOrder(r,true);
 }
 const home=(q='?claw=1')=>window.history.replaceState(null,'',q);
 function fresh(){setChallenge(null);home();begin(run?.pool??pool,newSeed());}
 function toSetup(){setPhase('setup');runRef.current=null;setRun(null);setChallenge(null);setPaused(false);home();}

 const finish=useCallback((r:CwRun)=>{
  const {bests:next,isBest:best}=saveCwBest(readBests(),r),beat=target>0&&r.points>target;
  writeBests(next);setBests(next);setIsBest(best);setPhase('end');setPaused(false);
  if(best&&r.points>0||beat)juice('best');else playJuice('finish');
  setAnnounce(`${cwEmptied(r)?'You emptied the machine.':'Out of coins.'} ${r.points} points, ${cwHits(r)} prizes.${best?' New best!':''}${target?beat?' You beat the challenge!':` The score to beat was ${target}.`:''}`);
 },[target]);
 // Three long clues can outgrow the panel on a phone, so the newest one is kept in view.
 useEffect(()=>{const list=shell.current?.querySelector('.cw-clues ol');if(list)list.scrollTop=clue?list.scrollHeight:0;},[clue,run?.order]);
 useEffect(()=>{if(phase!=='banner'||paused)return;const t=setTimeout(()=>setPhase('play'),2100);return()=>clearTimeout(t);},[phase,paused,run?.order]);
 // Fetch what is in the pit and the next few refills before they are needed.
 useEffect(()=>{if(run&&posters&&playing)for(const o of run.deal.orders.slice(run.order,run.order+3)){const slug=posters.get(o.refill);if(slug)new Image().src=posterUrl(slug);}},[run?.order,run?.seed,posters,playing]); // eslint-disable-line react-hooks/exhaustive-deps

 /** Shows how the order ended for a moment, then opens the next one. The XP is paid on the last grab, so leaving early never loses it. */
 const settle=useCallback((before:CwRun,next:CwRun,text:string)=>{
  closing.current=true;const good=next.points>before.points,perfect=next.perfect>before.perfect,seen={...next,order:before.order,over:false};
  commit(seen);setFlash({text:perfect?`Perfect machine +${cwPerfect}`:text,good,done:true});
  if(next.over&&next.log.length)awardProgress({kind:'claw',id:runId.current,at:Date.now(),hits:cwHits(next),won:cwEmptied(next)});
  setTimeout(()=>{
   if(runRef.current!==seen)return;
   commit(next);if(next.over)finish(next);else openOrder(next);
  },perfect?1900:next.still?1500:prizeLife*1000+250);
 },[commit,finish,openOrder]);

 const grab=useCallback((id:number,at:number):Said=>{
  const r=runRef.current;if(!r||r.over||closing.current)return {ok:false,text:''};
  const next=grabClaw(r,id,at);if(next===r)return {ok:false,text:'Already tried'};
  const title=movies[id].title;
  if(next.order!==r.order){
   const res=next.log[next.log.length-1],gold=isGold(r.deal,r.order,id);
   playChain(Math.min(10,next.streak+(gold?3:0)));playJuice('correct');vibrate('correct');if(gold||res.clue===1)launchConfetti({big:gold});
   setAnnounce(`${title}. Plus ${res.gain}.${next.perfect>r.perfect?` Perfect machine, plus ${cwPerfect}.`:''}`);settle(r,next,`${title} +${res.gain}`);
   return {ok:true,text:`+${num(res.gain)}`};
  }
  playJuice('wrong');vibrate('wrong');const coins=`${next.coins} ${next.coins===1?'coin':'coins'} left`;
  setAnnounce(`Not ${title}. ${coins}.${next.over?` It was ${movies[r.deal.orders[r.order].id].title}.`:''}`);
  if(next.over)settle(r,next,`It was ${movies[r.deal.orders[r.order].id].title}`);
  else{commit(next);setFlash({text:`Not ${title}`,good:false,done:false});}
  return {ok:false,text:'Wrong one'};
 },[commit,settle]);
 const miss=useCallback(()=>{
  const r=runRef.current;if(!r||r.over||closing.current)return;
  const next=missClaw(r),title=movies[r.deal.orders[r.order].id].title;
  playJuice('reveal');vibrate('wrong');setAnnounce(`It was ${title}. ${next.coins} coins left.`);settle(r,next,`It was ${title}`);
 },[settle]);
 const nextClue=useCallback((n:number)=>{setClue(n);setPeek(null);playJuice('clue');const r=runRef.current;if(r)setAnnounce(`Clue ${n+1}: ${r.deal.orders[r.order]?.clues[n]}`);},[]);
 const onAim=useCallback((a:Aim)=>setAim(a),[]),onTilt=useCallback((on:boolean)=>setTilted(on),[]);
 const gold=(id:number)=>!!run&&isGold(run.deal,run.order,id);
 function pick(id:number){
  const r=runRef.current;if(!r||closing.current)return;
  const res=grab(id,clue);if(!res.ok&&runRef.current&&!closing.current&&clue<2){setClue(clue+1);setPeek(null);}
 }

 useEffect(()=>{
  if(!playing)return;
  const held=new Set<string>(),steer=()=>rig.current?.drive((held.has('r')?1:0)-(held.has('l')?1:0));
  const side=(k:string)=>k==='ArrowLeft'||k==='a'||k==='A'?'l':k==='ArrowRight'||k==='d'||k==='D'?'r':'';
  const key=(e:KeyboardEvent)=>{
   if(e.metaKey||e.ctrlKey||e.altKey)return;
   if(!e.repeat&&(e.key==='Escape'||e.key==='p'||e.key==='P')){e.preventDefault();setPaused(p=>!p);return;}
   if(paused||e.repeat)return;
   if(still){if(/^[1-9]$/.test(e.key)){const b=shell.current?.querySelector<HTMLButtonElement>(`[data-pod="${e.key}"]`);if(b&&!b.disabled){e.preventDefault();b.click();}}return;}
   const s=side(e.key);if(s){e.preventDefault();held.add(s);steer();return;}
   // A focused button keeps its own Space and Enter.
   const onButton=(e.target as HTMLElement|null)?.closest?.('button');
   if(e.key==='ArrowDown'||(e.key===' '||e.key==='Enter')&&!onButton){e.preventDefault();if(phase==='banner')setPhase('play');else rig.current?.drop();}
   else if(e.key==='s'||e.key==='S')rig.current?.shake();
   else if(e.key==='n'||e.key==='N')rig.current?.nextClue();
  };
  const lift=(e:KeyboardEvent)=>{const s=side(e.key);if(s){held.delete(s);steer();}};
  const off=()=>{held.clear();steer();},hide=()=>{if(document.hidden)setPaused(true);};
  window.addEventListener('keydown',key);window.addEventListener('keyup',lift);window.addEventListener('blur',off);document.addEventListener('visibilitychange',hide);
  return()=>{window.removeEventListener('keydown',key);window.removeEventListener('keyup',lift);window.removeEventListener('blur',off);document.removeEventListener('visibilitychange',hide);};
 },[playing,paused,still,phase]);

 async function send(text:string){
  setFallback('');
  try{if(typeof navigator.share==='function'){await navigator.share({text});setNote('Shared.');return;}}
  catch(e){if((e as Error)?.name==='AbortError')return;}
  try{await navigator.clipboard.writeText(text);setNote('Copied. Paste it anywhere.');}
  catch{setFallback(text);setNote('Copy the text below.');}
 }

 const mult=cwMultiplier(run?.streak??0),best=cwBest(bests,run?.pool??pool,run?.still??still),busy=!!flash?.done;
 const view=peek??clue,showNext=()=>still?nextClue(Math.min(2,clue+1)):rig.current?.nextClue();
 const keep=(e:ReactPointerEvent)=>e.preventDefault(); // a press must not take focus from the arrow keys
 const play=playing&&run&&order?<div ref={shell} className="cw-play" role="dialog" aria-modal="true" aria-label="Claw Machine" tabIndex={-1} data-twist={still?'warm':machine.twist} data-still={still}>
  <p className="sr-only" role="status" aria-live="polite" aria-atomic="true">{announce}</p>
  <div className="cw-hud">
   <div className="cw-score"><b>{num(run.points)}</b><span>{target?`Beat ${num(target)}`:'Points'}</span></div>
   <div className="cw-mult" data-heat={mult}><b key={mult}>×{mult}</b><span>{run.streak} in a row</span></div>
   <div className="cw-coins" role="img" aria-label={`${run.coins} of ${cwCoins} coins left`}>{Array.from({length:cwCoins},(_,i)=><i key={i} data-on={i<run.coins}/>)}</div>
   <button type="button" className="cw-pause" aria-label="Pause" onClick={()=>setPaused(true)}><Pause size={22} aria-hidden="true"/></button>
  </div>
  <div className="cw-floor">
   <section className="cw-clues" aria-label="Clues">
    {!still&&<span className="cw-fuse" aria-hidden="true"><i ref={fuse}/></span>}
    <div className="cw-tabs">{order.clues.map((_,i)=><button type="button" key={i} data-state={i===view?'now':i<=clue?'seen':'shut'} aria-pressed={i===view} disabled={i>clue+1||i>clue&&busy} aria-label={i<=clue?`Clue ${i+1}`:`Show clue ${i+1}`} onPointerDown={keep} onClick={()=>i<=clue?setPeek(i):showNext()}>{i===clue+1?`Clue ${i+1}`:cwPoints[i]}</button>)}</div>
    <ol>{order.clues.map((text,i)=><li key={`${run.order}-${i}`} data-state={i===clue?'now':i<clue?'seen':'shut'} data-view={i===view}><b>{cwPoints[i]}</b>{i<=clue?<p>{text}</p>:i===clue+1&&!busy?<button type="button" onPointerDown={keep} onClick={showNext}>Show clue {i+1}</button>:<p aria-hidden="true">Clue {i+1}</p>}</li>)}</ol>
   </section>
   <div className="cw-slot"><div className="cw-cab">
    <div className="cw-marquee"><b>{still?`Machine ${machineOf(run.order)+1}`:machine.name}</b><span role="img" aria-label={`Prize ${run.order+1} of ${cwOrders}`}>{Array.from({length:cwPerMachine},(_,i)=>{const at=machineOf(run.order)*cwPerMachine+i,res=run.log[at];return <i key={i} data-state={res?res.clue?'won':'lost':at===run.order?'now':'next'}/>;})}</span></div>
    <div className="cw-window">
     {still?<div className="cw-pods">{pitAt(run.deal,run.order).map((id,i)=>{const out=run.wrong.includes(id),won=busy&&id===order.id;return <button type="button" key={id} data-pod={i+1} className="cw-pod" data-state={won?'won':out?'wrong':undefined} data-gold={gold(id)} disabled={out||busy} aria-label={`${movies[id].title}${gold(id)?', gold, double points':''}${out?', wrong':''}`} onClick={()=>pick(id)}><Art slug={posters?.get(id)} title={movies[id].title} className="cw-art"/><b>{movies[id].title}</b><kbd aria-hidden="true">{i+1}</kbd></button>;})}</div>
     :posters&&<Stage key={run.seed} pit={pitAt(run.deal,run.order)} target={order.id} order={run.order} wrong={run.wrong} gold={gold} machine={machine} posters={posters} running={phase==='play'&&!paused} frozen={paused} rigRef={rig} fuseRef={fuse} onAim={onAim} onGrab={grab} onClue={nextClue} onTimeout={miss} onTilt={onTilt}/>}
     {phase==='banner'&&<button type="button" className="cw-banner" key={run.order} data-twist={machine.twist} onClick={()=>setPhase('play')}><span>Machine {machineOf(run.order)+1} of {cwMachines.length}</span><strong>{machine.name}</strong><span>{machine.rule}</span></button>}
    </div>
   </div></div>
   <div className="cw-front">
    <p className="cw-led" data-tone={flash?flash.good?'good':'bad':tilted?'bad':aim?aim.solid?'good':'edge':'off'}><span>{flash&&(busy||!aim)?flash.text:tilted?'Tilt. Hands off for a second.':still?'Pick a capsule':aim?movies[aim.id].title:'Aim the claw'}</span></p>
    {still?<button type="button" className="cw-skip" disabled={busy} onClick={miss}>Skip for a coin</button>
    :<div className="cw-deck"><Stick onDrive={v=>rig.current?.drive(v)}/><button type="button" className="cw-shake" onPointerDown={keep} onClick={()=>rig.current?.shake()}><Vibrate size={22} aria-hidden="true"/>Shake</button><button type="button" className="cw-drop" onPointerDown={keep} disabled={busy||tilted} onClick={()=>rig.current?.drop()}><ArrowDownToLine size={26} aria-hidden="true"/>Drop</button></div>}
    {!still&&<p className="cw-keys"><kbd>←</kbd><kbd>→</kbd> move <kbd>Space</kbd> drop <kbd>S</kbd> shake <kbd>N</kbd> next clue</p>}
   </div>
   <ul className="cw-shelf" aria-label="Prizes">{run.log.filter(x=>x.clue).slice(-12).map(x=><li key={x.id}><Art slug={posters?.get(x.id)} title={movies[x.id].title} className="cw-art"/><span className="sr-only">{movies[x.id].title}</span></li>)}</ul>
  </div>
  {paused&&<div className="cw-paused"><div role="group" aria-label="Paused"><h2>Paused</h2><button type="button" className="practice-primary" autoFocus onClick={()=>setPaused(false)}><Play size={20} aria-hidden="true"/>Keep grabbing</button><button type="button" className="cw-quiet" onClick={toSetup}>Walk away</button></div></div>}
 </div>:null;

 return <section className="practice-area cw-area" aria-label="Claw Machine">
  <div className="practice-nav"><button type="button" className="text-button" onClick={onBack}>Back to game intro</button>{phase==='end'&&run&&<span className="practice-badge">CLAW MACHINE · {poolLabel(run.pool).toUpperCase()}</span>}</div>
  {play&&createPortal(play,document.body)}

  {phase==='setup'&&<div className="practice-panel cw-setup">
   <div className="cw-intro">
    <div className="cw-intro-copy">
     <h1 id="cw-title" tabIndex={-1} ref={heading}>Claw <em>Machine</em></h1>
     <p className="practice-lede">Nine movies are stuck in a claw machine. Three clues say which one to grab.</p>
     <ul className="cw-rules">
      <li><b>300</b>Grab it on the first clue for the most. It drops to 200, then 100.</li>
      <li><b>×3</b>Streaks multiply. Gold capsules pay double.</li>
      <li><b className="cw-rule-coins"><i/><i/><i/></b>A wrong grab or a lost capsule costs a coin. Slips are free.</li>
     </ul>
    </div>
    <ClawArt/>
   </div>
   {failed&&<p className="cw-error" role="alert">The posters didn’t load. <button type="button" className="text-button" onClick={()=>{setFailed(false);setAttempt(a=>a+1);}}>Try again</button></p>}
   {challenge&&<div className="cw-dare"><strong>Beat {num(challenge.target)} points</strong><p>A friend sent you this machine. Same capsules, same clues. {poolLabel(challenge.pool)}.</p></div>}
   {!challenge&&<fieldset className="practice-field"><legend>Pool</legend><div className="practice-choices">{practicePools.map(o=><button type="button" key={o.value} aria-pressed={o.value===pool} onClick={()=>setPool(o.value)}>{o.label}</button>)}</div></fieldset>}
   {!(challenge&&param('still')==='1')&&<fieldset className="practice-field"><legend>Claw</legend><div className="practice-choices"><button type="button" aria-pressed={!still} onClick={()=>setStill(false)}>I’ll steer</button><button type="button" aria-pressed={still} onClick={()=>setStill(true)}>Just pick</button></div></fieldset>}
   <p className="cw-mode-note">{still?'No clock and nothing moves. Tap a capsule, or use Tab and the number keys.':`${cwMachines.length} machines, ${cwPerMachine} prizes each, and every machine has its own trick.`}</p>
   <div className="cw-go"><button type="button" className="practice-primary" disabled={!posters} onClick={()=>challenge?begin(challenge.pool,challenge.seed):begin(pool,newSeed())}>{!posters?'Loading posters…':challenge?'Accept the challenge':'Insert coin'}</button>{challenge?<button type="button" className="text-button" onClick={toSetup}>Play my own machine</button>:best?<span>Your best: <b>{num(best)}</b></span>:null}</div>
  </div>}

  {phase==='end'&&run&&<div className="practice-panel practice-end-panel">
   <p className="sr-only" role="status">{announce}</p>
   <h1 id="cw-title" tabIndex={-1} ref={heading} aria-label={`${run.points} points.`}><CountUp value={run.points}/> <em>points.</em></h1>
   <p className="cw-verdict">{cwEmptied(run)?'You emptied the machine.':`Out of coins on machine ${machineOf(Math.max(0,run.log.length-1))+1}${run.still?'':`, ${cwMachines[machineOf(Math.max(0,run.log.length-1))].name}`}.`}</p>
   {isBest&&run.points>0&&<p className="practice-newbest"><Trophy size={18} aria-hidden="true"/>New best!</p>}
   {target>0&&<p className="cw-versus" data-won={run.points>target}>{run.points>target?`Challenge beaten by ${num(run.points-target)} points.`:run.points===target?'Dead heat. Exactly the same score.':`${num(target-run.points)} points short of ${num(target)}.`}</p>}
   <div className="practice-stats"><div><b>{cwHits(run)}</b><span>Prizes</span></div><div><b>{run.bestStreak}</b><span>Best streak</span></div><div><b>{num(best)}</b><span>Personal best</span></div></div>
   <div className="practice-actions">
    <button type="button" className="practice-primary" onClick={fresh}><RotateCcw size={18} aria-hidden="true"/>New machine</button>
    <button type="button" className="practice-share" onClick={()=>void send(cwShareText(run))}><Link2 size={18} aria-hidden="true"/>Challenge a friend</button>
    <button type="button" className="text-button" onClick={toSetup}>Change setup</button>
   </div>
   <p className="practice-share-note" role="status">{note||'Your link opens the same machine, with your score to beat.'}</p>
   {fallback&&<textarea className="practice-share-text" readOnly rows={4} aria-label="Result text to copy" value={fallback} onFocus={e=>e.currentTarget.select()}/>}
   <h2 className="cw-sub">Your haul</h2>
   <ol className="cw-haul">{run.log.map(x=><li key={x.id} data-clue={x.clue}><Art slug={posters?.get(x.id)} title={movies[x.id].title} className="cw-art"/><b>{movies[x.id].title}</b><small>{x.clue?`+${num(x.gain)} on clue ${x.clue}`:'Got away'}</small></li>)}</ol>
   <ShareCardButton data={cwCardData(run,isBest)}/>
  </div>}
 </section>;
}

/** Decoration for the setup panel: a small cabinet that plays itself. */
function ClawArt(){
 return <span className="cw-toy" aria-hidden="true"><span className="cw-toy-top"/><span className="cw-toy-glass">{['jaws','pathaan','titanic','shrek','inception'].map((p,i)=><i key={p} style={{'--p':`url(${posterUrl(p)})`,'--i':i} as CSSProperties}/>)}<s><u/><u/></s></span></span>;
}
