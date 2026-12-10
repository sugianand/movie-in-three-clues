'use client';
import {useEffect,useRef,useState,type CSSProperties} from 'react';
import {peekLevelFor,posterUrl} from '@/lib/poster-peek';

/** A poster that sharpens with each clue: CSS blur on the image, plus a tiny canvas downscale shown as hard pixels on top. */
export function PosterPeek({slug,stage,revealed,title}:{slug:string;stage:number;revealed:boolean;title:string}){
 const [loaded,setLoaded]=useState(false),[failed,setFailed]=useState(false);
 const img=useRef<HTMLImageElement>(null),canvas=useRef<HTMLCanvasElement>(null);
 const level=peekLevelFor(stage,revealed);
 const draw=()=>{
  const im=img.current,c=canvas.current;
  if(!im||!c||!im.naturalWidth)return;
  const cols=level.pixelCols,rows=Math.max(1,Math.round(cols*im.naturalHeight/im.naturalWidth));
  c.width=cols;c.height=rows;
  const ctx=c.getContext('2d');if(!ctx)return;
  ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';ctx.drawImage(im,0,0,cols,rows);
 };
 useEffect(()=>{if(loaded)draw();// eslint-disable-next-line react-hooks/exhaustive-deps
 },[loaded,level.pixelCols]);
 useEffect(()=>{if(img.current?.complete&&img.current.naturalWidth)setLoaded(true);},[]);
 const vars={'--peek-blur':`${level.blurPx}px`,'--peek-pix-blur':`${Math.round(level.blurPx*.35)}px`,'--peek-sat':level.saturate,'--peek-bright':level.brightness,'--peek-pix':level.pixelOpacity} as CSSProperties;
 if(failed)return null;
 return <figure className="peek-frame" style={vars} data-stage={level.stage} data-loaded={loaded} data-revealed={revealed} role="img" aria-label={revealed?`Poster of ${title}`:'Movie poster, hidden until you finish the round'}>
  <div className="peek-art" aria-hidden="true">
   {/* eslint-disable-next-line @next/next/no-img-element */}
   <img ref={img} className="peek-img" src={posterUrl(slug)} alt="" draggable={false} onLoad={()=>setLoaded(true)} onError={()=>setFailed(true)}/>
   <canvas ref={canvas} className="peek-pixels"/>
   <span className="peek-shine"/>
  </div>
  <span className="peek-mark" aria-hidden="true" data-on={level.showMark&&!revealed}>?</span>
  <figcaption className="peek-cap" aria-hidden="true">{revealed?'Revealed':level.stage===0?'Blurry':level.stage===1?'Sharper':'Almost clear'}</figcaption>
 </figure>;
}
