'use client';
import {useCallback,useEffect,useRef} from 'react';

/** TV static on a small canvas, stretched by CSS. Returns the ref for the canvas and a function that takes how long it should last, in ms. Reduced motion gets none. */
export function useSnow(){
 const canvas=useRef<HTMLCanvasElement>(null),raf=useRef(0),until=useRef(0);
 useEffect(()=>()=>{cancelAnimationFrame(raf.current);raf.current=0;},[]);
 const snow=useCallback((ms:number)=>{
  const c=canvas.current,g=c?.getContext('2d');if(!c||!g||window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)return;
  until.current=Math.max(until.current,performance.now()+ms);if(raf.current)return;
  const frame=g.createImageData(c.width,c.height),px=new Uint32Array(frame.data.buffer);
  const step=(now:number)=>{
   if(now>=until.current){raf.current=0;c.dataset.on='false';return;}
   const bar=Math.floor(now/7)%(c.height+24);
   for(let i=0;i<px.length;i++){const y=Math.floor(i/c.width),v=Math.floor(Math.random()*(y>bar-24&&y<bar?255:175));px[i]=0xff000000|v<<16|v<<8|v;}
   g.putImageData(frame,0,0);raf.current=requestAnimationFrame(step);
  };
  c.dataset.on='true';raf.current=requestAnimationFrame(step);
 },[]);
 return [canvas,snow] as const;
}
