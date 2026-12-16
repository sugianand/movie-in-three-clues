'use client';
import {useEffect,useRef,useState,type ReactNode} from 'react';
import {Art} from '@/components/cap-game';
import {posterUrl} from '@/lib/poster-peek';
import {lensColor,lensColumns} from '@/lib/warmer';

const reduced=()=>!!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/** Ice creeping in from all four edges: branching needles, drawn once and faded as the picture warms up. */
function drawFrost(el:HTMLCanvasElement){
 const c=el.getContext('2d');if(!c)return;
 const w=el.width,h=el.height;let n=7;const rng=()=>{n=(n*16807)%2147483647;return n/2147483647;};
 const rim=c.createRadialGradient(w/2,h/2,Math.min(w,h)*.3,w/2,h/2,Math.hypot(w,h)*.52);rim.addColorStop(0,'rgba(190,235,255,0)');rim.addColorStop(.6,'rgba(190,235,255,.22)');rim.addColorStop(1,'rgba(235,250,255,.85)');
 c.fillStyle=rim;c.fillRect(0,0,w,h);c.lineCap='round';
 const needle=(x:number,y:number,a:number,len:number,deep:number)=>{
  const x2=x+Math.cos(a)*len,y2=y+Math.sin(a)*len;
  c.strokeStyle=`rgba(240,251,255,${.28+deep*.16})`;c.lineWidth=.5+deep*.55;c.beginPath();c.moveTo(x,y);c.lineTo(x2,y2);c.stroke();
  if(deep>0)for(let i=1;i<6;i++)for(const s of [-1,1]){const t=i/6;needle(x+(x2-x)*t,y+(y2-y)*t,a+s*1.047,len*(1-t)*.5,deep-1);}
 };
 for(let i=0;i<46;i++){
  const side=i%4,t=rng(),x=side===0?0:side===1?w:t*w,y=side===2?0:side===3?h:t*h;
  needle(x,y,Math.atan2(h/2-y,w/2-x)+(rng()-.5)*.9,w*(.1+rng()*.22),2);
 }
}

/**
 * The hidden poster through a heat camera. `best` (0 to 100) sets both the colours and how many pixels there are,
 * so the picture really does come into focus as the hunt warms up. `live` adds sensor flicker.
 */
export function HeatCamera({slug,title,best,reveal=false,live=true,children}:{slug:string|undefined;title:string;best:number;reveal?:boolean;live?:boolean;children?:ReactNode}){
 const screen=useRef<HTMLCanvasElement>(null),ice=useRef<HTMLCanvasElement>(null),goal=useRef(best),[ready,setReady]=useState(false);
 // With no flicker there is no loop running, so every new temperature draws its own picture.
 const [calm]=useState(()=>typeof window!=='undefined'&&reduced()),still=calm||!live,step=still?best:-1;
 useEffect(()=>{goal.current=best;},[best]);
 useEffect(()=>{if(ice.current)drawFrost(ice.current);},[]);
 useEffect(()=>{
  const el=screen.current,out=el?.getContext('2d'),small=document.createElement('canvas'),src=small.getContext('2d',{willReadFrequently:true});
  if(!el||!out||!src||reveal)return;
  let img:HTMLImageElement|null=null,heat=goal.current,light:Float32Array|null=null,raf=0,last=0,drawn=-1,gone=false;
  const measure=(cols:number)=>{
   const rows=Math.round(cols*1.5);small.width=el.width=cols;small.height=el.height=rows;light=new Float32Array(cols*rows);
   if(!img){for(let i=0;i<light.length;i++){const x=(i%cols)/cols-.5,y=Math.floor(i/cols)/rows-.5;light[i]=Math.max(0,1-Math.hypot(x*1.7,y*1.4)*1.5);}return;}
   // Shrink in halves: one big step would skip most of the poster and leave noise.
   let from:CanvasImageSource=img,w=img.naturalWidth,h=img.naturalHeight;
   while(w/2>cols){const half=document.createElement('canvas');half.width=w=Math.ceil(w/2);half.height=h=Math.ceil(h/2);half.getContext('2d')?.drawImage(from,0,0,w,h);from=half;}
   src.drawImage(from,0,0,cols,rows);
   const d=src.getImageData(0,0,cols,rows).data;let lo=1,hi=0;
   for(let i=0;i<light.length;i++){const v=(d[i*4]*.35+d[i*4+1]*.5+d[i*4+2]*.15)/255;light[i]=v;lo=Math.min(lo,v);hi=Math.max(hi,v);}
   const span=Math.max(.12,hi-lo);for(let i=0;i<light.length;i++)light[i]=(light[i]-lo)/span;
  };
  const paint=()=>{
   const cols=lensColumns(heat);if(!light||cols!==drawn){measure(cols);drawn=cols;}
   const px=out.createImageData(el.width,el.height),flick=still?0:.1;
   for(let i=0;i<light!.length;i++){const [r,g,b]=lensColor(Math.max(0,light![i]+(Math.random()-.5)*flick),heat/100);px.data.set([r,g,b,255],i*4);}
   out.putImageData(px,0,0);
  };
  const loop=(now:number)=>{
   raf=requestAnimationFrame(loop);if(now-last<70||document.hidden)return;last=now;
   heat+=(goal.current-heat)*.16;if(Math.abs(goal.current-heat)<.4)heat=goal.current;paint();
  };
  const begin=()=>{if(gone)return;drawn=-1;setReady(true);if(still){heat=goal.current;paint();}else{cancelAnimationFrame(raf);raf=requestAnimationFrame(loop);}};
  begin();
  if(slug){const i=new Image();i.onload=()=>{img=i;begin();};i.src=posterUrl(slug);}
  return()=>{gone=true;cancelAnimationFrame(raf);};
 },[slug,reveal,still,step]);
 return <div className="wm-cam" data-ready={ready} data-reveal={reveal}>
  {reveal&&<Art slug={slug} title={title} className="wm-poster"/>}
  <canvas ref={screen} className="wm-lens" width={5} height={8} aria-hidden="true"/>
  <canvas ref={ice} className="wm-frost" width={300} height={450} style={{opacity:reveal?0:Math.max(0,1-best/62)}} aria-hidden="true"/>
  <span className="wm-view" aria-hidden="true"/>
  {children}
 </div>;
}
