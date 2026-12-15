'use client';
import {useCallback,useEffect,useLayoutEffect,useRef,useState,type KeyboardEvent,type PointerEvent,type RefObject} from 'react';
import {playScratch} from '@/lib/juice-sound';
import {posterUrl} from '@/lib/poster-peek';
import {coinRadius,foilCols,scratchLine,titleRow,type Foil} from '@/lib/scratch';

// The canvas keeps one size and CSS scales it, so a rotate or resize never has to repaint the foil.
const W=600,H=900,unit=W/foilCols,coin=coinRadius*W;
const reduced=()=>!!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const silver=['#eef2fb','#9aa5bf','#fbfcff','#8490ad','#dde3f0'],gold=['#fff2b8','#d1921b','#ffe58a','#b0740d','#ffd65c'];
type Ctx=CanvasRenderingContext2D;
type Fleck={x:number;y:number;vx:number;vy:number;r:number;spin:number;turn:number;life:number;fill:string};

/** A ragged blob, so the edges look torn rather than cut. */
function blob(ctx:Ctx,x:number,y:number,r:number){
 ctx.beginPath();
 for(let i=0;i<14;i++){const a=i/14*Math.PI*2,d=r*(.8+Math.random()*.26);ctx.lineTo(x+Math.cos(a)*d,y+Math.sin(a)*d);}
 ctx.closePath();ctx.fill();
}
function paintFoil(ctx:Ctx,golden:boolean,foil:Foil){
 const css=getComputedStyle(document.documentElement),token=(n:string,d:string)=>css.getPropertyValue(n).trim()||d;
 const safe=(c:string,d:string)=>typeof CSS!=='undefined'&&CSS.supports('color',c)&&!c.includes('var(')?c:d;
 ctx.globalCompositeOperation='source-over';ctx.globalAlpha=1;ctx.clearRect(0,0,W,H);
 const metal=ctx.createLinearGradient(0,0,W,H);(golden?gold:silver).forEach((c,i)=>metal.addColorStop(i/4,c));
 ctx.fillStyle=metal;ctx.fillRect(0,0,W,H);
 if(!golden){
  // The theme's own gradient, laid over the silver like an oil film.
  const tint=ctx.createLinearGradient(0,H,W,0);
  ([['--gz-c','#22d3ee'],['--gz-a','#3d63f5'],['--gz-b','#a855f7']] as const).forEach(([n,d],i)=>tint.addColorStop(i/2,safe(token(n,d),d)));
  ctx.globalCompositeOperation='multiply';ctx.globalAlpha=.6;ctx.fillStyle=tint;ctx.fillRect(0,0,W,H);
  ctx.globalCompositeOperation='source-over';ctx.globalAlpha=1;
 }
 // Security print: rows of tiny monograms, then grain.
 ctx.save();ctx.translate(W/2,H/2);ctx.rotate(-.32);ctx.textAlign='center';ctx.textBaseline='middle';ctx.font="900 30px Unbounded,'Arial Black',sans-serif";
 for(let y=-600,row=0;y<600;y+=62,row++)for(let x=-560;x<600;x+=104){ctx.fillStyle=(row+Math.round(x/104))%2?'rgba(255,255,255,.26)':'rgba(10,12,28,.13)';ctx.fillText('3C',x+(row%2)*52,y);}
 ctx.restore();
 for(let i=0;i<2200;i++){ctx.fillStyle=i%2?'rgba(255,255,255,.3)':'rgba(8,10,24,.16)';ctx.fillRect(Math.random()*W,Math.random()*H,1+Math.random()*2.4,1+Math.random()*1.6);}
 // The title zone: hazard stripes, because this foil costs three times as much.
 const top=titleRow*unit;
 ctx.save();ctx.beginPath();ctx.rect(0,top,W,H-top);ctx.clip();
 ctx.fillStyle='rgba(9,10,24,.34)';ctx.fillRect(0,top,W,H-top);
 ctx.strokeStyle='rgba(255,255,255,.17)';ctx.lineWidth=22;for(let x=-H;x<W+H;x+=62){ctx.beginPath();ctx.moveTo(x,H);ctx.lineTo(x+H-top,top);ctx.stroke();}
 ctx.restore();
 ctx.strokeStyle='rgba(255,255,255,.85)';ctx.lineWidth=4;ctx.setLineDash([16,12]);ctx.beginPath();ctx.moveTo(0,top);ctx.lineTo(W,top);ctx.stroke();ctx.setLineDash([]);
 ctx.textAlign='center';ctx.textBaseline='middle';
 ctx.fillStyle='#fff';ctx.font="900 46px Unbounded,'Arial Black',sans-serif";ctx.fillText('TITLE ZONE',W/2,top+104);
 ctx.font="800 33px Outfit,system-ui,sans-serif";ctx.fillText('Foil here costs ×3',W/2,top+158);
 // A foil restored after a refresh or a theme change comes back with its holes.
 ctx.globalCompositeOperation='destination-out';ctx.fillStyle='#000';
 for(let i=0;i<foil.length;i++)if(foil[i]){ctx.beginPath();ctx.arc((i%foilCols+.5)*unit,(Math.floor(i/foilCols)+.5)*unit,unit*.82,0,Math.PI*2);ctx.fill();}
}

/**
 * A poster under scratch-off foil. `foil` is owned by the parent and changed in place; `onScratch` fires whenever
 * squares come off and `onRest` when the coin lifts.
 */
export function ScratchFoil({slug,golden=false,foil,revealed=false,demo=false,onScratch,onRest}:{slug:string|undefined;golden?:boolean;foil:RefObject<Foil>;revealed?:boolean;demo?:boolean;onScratch:()=>void;onRest?:()=>void}){
 const canvas=useRef<HTMLCanvasElement>(null),dust=useRef<HTMLCanvasElement>(null),coinEl=useRef<HTMLSpanElement>(null),box=useRef<HTMLDivElement>(null);
 const held=useRef<{id:number;x:number;y:number;at:number}|null>(null),spot=useRef({x:.5,y:.4}),flecks=useRef<Fleck[]>([]),raf=useRef(0),lastBuzz=useRef(0);
 const [painted,setPainted]=useState(false),[broken,setBroken]=useState(false),[pressing,setPressing]=useState(false);

 useLayoutEffect(()=>{
  const ctx=canvas.current?.getContext('2d');if(!ctx)return;
  let live=true;const paint=()=>{if(live&&canvas.current?.dataset.open!=='true')paintFoil(ctx,golden,foil.current);};
  // The foil goes on before the poster is ever visible.
  paint();setPainted(true);
  // Repaint once the display font is in, unless the player already started.
  if(document.fonts?.status!=='loaded')void document.fonts?.ready.then(()=>{if(!foil.current.some(Boolean))paint();});
  const themes=new MutationObserver(paint);themes.observe(document.documentElement,{attributes:true,attributeFilter:['data-cinema-theme']});
  return()=>{live=false;themes.disconnect();};
 },[golden,foil]);
 useEffect(()=>()=>cancelAnimationFrame(raf.current),[]);

 // Called: the rest of the foil burns away from where the coin last was.
 useEffect(()=>{
  const el=canvas.current,ctx=el?.getContext('2d');if(!revealed||!el||!ctx)return;
  el.dataset.open='true';
  if(reduced()){ctx.clearRect(0,0,W,H);return;}
  const from=performance.now(),x=spot.current.x*W,y=spot.current.y*H;let id=0;
  ctx.globalCompositeOperation='destination-out';ctx.fillStyle='#000';
  const step=(now:number)=>{
   const t=Math.min(1,(now-from)/560);blob(ctx,x,y,t*t*1400+20);
   if(t<1)id=requestAnimationFrame(step);else ctx.clearRect(0,0,W,H);
  };
  id=requestAnimationFrame(step);return()=>cancelAnimationFrame(id);
 },[revealed]);

 /* ---------- Foil flecks ---------- */
 const fall=useCallback(function tick(){
  const el=dust.current,ctx=el?.getContext('2d');if(!el||!ctx)return;
  ctx.clearRect(0,0,el.width,el.height);
  flecks.current=flecks.current.filter(f=>f.life>0&&f.y<el.height+20);
  for(const f of flecks.current){
   f.vy+=.42;f.x+=f.vx;f.y+=f.vy;f.vx*=.985;f.turn+=f.spin;f.life-=.016;
   ctx.save();ctx.globalAlpha=Math.min(1,f.life*2);ctx.translate(f.x,f.y);ctx.rotate(f.turn);ctx.scale(1,Math.cos(f.turn*1.7));ctx.fillStyle=f.fill;ctx.fillRect(-f.r,-f.r/2,f.r*2,f.r);ctx.restore();
  }
  raf.current=flecks.current.length?requestAnimationFrame(tick):0;
 },[]);
 function shed(x:number,y:number,n:number){
  if(reduced())return;
  const fills=golden?gold:silver;
  for(let i=0;i<n&&flecks.current.length<110;i++){const a=Math.random()*Math.PI*2;flecks.current.push({x:x*W+Math.cos(a)*coin*.8,y:y*H+Math.sin(a)*coin*.8,vx:(Math.random()-.5)*7,vy:-Math.random()*5-1,r:3+Math.random()*6,spin:(Math.random()-.5)*.4,turn:Math.random()*6,life:1,fill:fills[i%fills.length]});}
  if(!raf.current)raf.current=requestAnimationFrame(fall);
 }

 function scratch(x0:number,y0:number,x1:number,y1:number,speed:number){
  const ctx=canvas.current?.getContext('2d');if(!ctx||revealed)return;
  ctx.globalCompositeOperation='destination-out';ctx.globalAlpha=1;ctx.fillStyle='#000';
  const far=Math.hypot((x1-x0)*W,(y1-y0)*H),steps=Math.max(1,Math.ceil(far/9));
  for(let i=far?1:0;i<=steps;i++)blob(ctx,(x0+(x1-x0)*i/steps)*W,(y0+(y1-y0)*i/steps)*H,coin);
  const off=scratchLine(foil.current,x0,y0,x1,y1);
  if(!off)return;
  shed(x1,y1,Math.min(7,1+Math.round(off/3)));playScratch(speed);
  const now=performance.now();if(now-lastBuzz.current>70){lastBuzz.current=now;try{navigator.vibrate?.(5);}catch{}}
  onScratch();
 }
 function moveCoin(x:number,y:number){
  spot.current={x,y};const el=coinEl.current;
  if(el){el.style.left=`${x*100}%`;el.style.top=`${y*100}%`;el.style.transform=`translate(-50%,-50%) rotate(${Math.round((x*2+y)*160)}deg)`;}
 }
 const at=(e:PointerEvent)=>{const r=box.current!.getBoundingClientRect();return {x:(e.clientX-r.left)/r.width,y:(e.clientY-r.top)/r.height};};
 function down(e:PointerEvent<HTMLDivElement>){
  if(revealed||e.button!==0||held.current)return;
  try{e.currentTarget.setPointerCapture(e.pointerId);}catch{}
  const p=at(e);held.current={id:e.pointerId,...p,at:performance.now()};setPressing(true);moveCoin(p.x,p.y);scratch(p.x,p.y,p.x,p.y,.2);
 }
 function move(e:PointerEvent<HTMLDivElement>){
  const p=at(e),h=held.current;
  if(!h){if(e.pointerType==='mouse'&&!revealed)moveCoin(p.x,p.y);return;}
  if(h.id!==e.pointerId)return;
  const now=performance.now(),speed=Math.min(1,Math.hypot(p.x-h.x,p.y-h.y)/Math.max(4,now-h.at)*320);
  moveCoin(p.x,p.y);scratch(h.x,h.y,p.x,p.y,speed);held.current={...h,...p,at:now};
 }
 function up(e:PointerEvent<HTMLDivElement>){if(held.current?.id!==e.pointerId)return;held.current=null;setPressing(false);onRest?.();}
 function key(e:KeyboardEvent<HTMLDivElement>){
  if(revealed||e.metaKey||e.ctrlKey||e.altKey)return;
  const dir={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key],s=spot.current;
  if(dir){
   e.preventDefault();const x=Math.max(.04,Math.min(.96,s.x+dir[0]/12)),y=Math.max(.03,Math.min(.97,s.y+dir[1]/18));
   moveCoin(x,y);if(e.shiftKey){scratch(s.x,s.y,x,y,.5);onRest?.();}
  }else if(e.key===' '){e.preventDefault();scratch(s.x,s.y,s.x,s.y,.4);onRest?.();}
 }
 return <div className="so-window" data-golden={golden} data-held={pressing} data-open={revealed}>
  <div ref={box} className="so-foil" data-demo={demo} {...(demo?{'aria-hidden':true}:revealed?{}:{tabIndex:0,role:'application','aria-label':'Poster under foil. Arrow keys move the coin, Space scratches one spot, Shift and an arrow key scratches a line.'})}
   onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onKeyDown={key} onContextMenu={e=>e.preventDefault()}>
   {slug&&!broken
    // eslint-disable-next-line @next/next/no-img-element
    ?<img className="so-poster" style={{visibility:painted?'visible':'hidden'}} src={posterUrl(slug)} alt="" draggable={false} width={400} height={600} onError={()=>setBroken(true)}/>
    :<span className="so-poster so-blank" aria-hidden="true">No poster. Use the clues.</span>}
   <canvas ref={canvas} width={W} height={H} aria-hidden="true"/>
   {!revealed&&<span ref={coinEl} className="so-coin" style={{left:'50%',top:'40%',transform:'translate(-50%,-50%)'}} aria-hidden="true"><b>3C</b></span>}
  </div>
  <canvas ref={dust} className="so-dust" width={W} height={H+260} aria-hidden="true"/>
 </div>;
}
