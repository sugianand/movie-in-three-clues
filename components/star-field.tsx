'use client';
import {useEffect,useRef} from 'react';

/* Deep space behind Star Hop. The stars drift, and every change of `jump` is a burst of light speed. One canvas, nothing to download. */
const count=260,depth=900;
export function StarField({jump}:{jump:number}){
 const ref=useRef<HTMLCanvasElement>(null),burst=useRef(0);
 useEffect(()=>{if(jump)burst.current=1;},[jump]);
 useEffect(()=>{
  const el=ref.current,c=el?.getContext('2d');if(!el||!c)return;
  const calm=window.matchMedia?.('(prefers-reduced-motion: reduce)').matches,css=getComputedStyle(document.documentElement);
  const ink=['#ffffff','#ffffff',...['--gz-c','--gz-a','--gz-b'].map(v=>css.getPropertyValue(v).trim()||'#9fc4ff')];
  // A fresh star starts anywhere; one that flew past the camera starts again at the back.
  const stars=Array.from({length:count},(_,i)=>({x:(Math.random()-.5)*2200,y:(Math.random()-.5)*1800,z:Math.random()*depth+1,ink:ink[i%ink.length]}));
  let w=0,h=0,frame=0,last=0;
  const draw=(dt:number)=>{
   const fast=burst.current,step=(26+fast*fast*3600)*dt;
   c.clearRect(0,0,w,h);c.lineCap='round';
   for(const s of stars){
    const z0=s.z;s.z-=step;
    const k0=420/z0,k=420/Math.max(1,s.z),x=w/2+s.x*k,y=h/2+s.y*k;
    if(s.z<=1||x<-60||x>w+60||y<-60||y>h+60){s.z=depth;s.x=(Math.random()-.5)*2200;s.y=(Math.random()-.5)*1800;if(fast<.1)continue;}
    const near=1-z0/depth;c.globalAlpha=Math.min(1,.25+near*.9);c.strokeStyle=c.fillStyle=s.ink;
    if(fast>.05){if(Math.hypot(s.x*(k-k0),s.y*(k-k0))>h*.7)continue;c.lineWidth=.8+near*2.6;c.beginPath();c.moveTo(w/2+s.x*k0,h/2+s.y*k0);c.lineTo(x,y);c.stroke();}
    else{c.beginPath();c.arc(x,y,.6+near*1.7,0,7);c.fill();}
   }
   c.globalAlpha=1;burst.current=Math.max(0,fast-dt*1.5);
  };
  const size=()=>{const r=Math.min(1.5,window.devicePixelRatio||1);w=window.innerWidth;h=window.innerHeight;el.width=Math.round(w*r);el.height=Math.round(h*r);c.setTransform(r,0,0,r,0,0);draw(0);};
  size();window.addEventListener('resize',size);
  if(calm)return()=>window.removeEventListener('resize',size);
  const loop=(t:number)=>{draw(Math.min(.05,(t-last)/1000));last=t;frame=requestAnimationFrame(loop);};
  frame=requestAnimationFrame(t=>{last=t;loop(t);});
  return()=>{cancelAnimationFrame(frame);window.removeEventListener('resize',size);};
 },[]);
 return <div className="sh-space" aria-hidden="true"><canvas ref={ref}/></div>;
}
