'use client';
import {useEffect,useMemo,useState} from 'react';
import {Download,ImageDown} from 'lucide-react';
import {renderShareCardPng,shareOrDownload,shareCardFilename,shareCardAlt,cardUrlHref,type ShareCardData} from '@/lib/share-card';

/** Pre-renders the PNG so the tap can open the native share sheet immediately (keeps mobile user activation). */
export function ShareCardButton({data,label='Share image card'}:{data:ShareCardData;label?:string}){
 const key=JSON.stringify(data),stable=useMemo(()=>data,[key]); // eslint-disable-line react-hooks/exhaustive-deps
 const [image,setImage]=useState<{file:File;url:string}|null>(null),[error,setError]=useState(''),[note,setNote]=useState(''),[busy,setBusy]=useState(false);
 useEffect(()=>{
  let cancelled=false,url='';
  void (async()=>{
   try{const blob=await renderShareCardPng(stable);if(cancelled)return;url=URL.createObjectURL(blob);setImage({file:new File([blob],shareCardFilename(stable),{type:'image/png'}),url});setError('');}
   catch(e){if(!cancelled)setError(e instanceof Error?e.message:'Image export is unavailable.');}
  })();
  return()=>{cancelled=true;if(url)URL.revokeObjectURL(url);};
 },[stable]);
 async function go(){
  if(!image||busy)return;setBusy(true);setNote('');
  try{const r=await shareOrDownload(image.file,`Can you beat my score? ${cardUrlHref}`);setNote(r==='shared'?'Image shared.':r==='downloaded'?'Saved the PNG to your downloads.':'');}
  finally{setBusy(false);}
 }
 return <div className="share-card">
  {image&&<img className="share-card-preview" src={image.url} width={1080} height={1350} alt={shareCardAlt(stable)}/>}
  <div className="share-card-actions">
   <button type="button" disabled={!image||busy} onClick={()=>void go()}><ImageDown size={18} aria-hidden="true"/>{image?label:'Preparing image…'}</button>
   {image&&<a href={image.url} download={image.file.name}><Download size={18} aria-hidden="true"/>Save PNG</a>}
  </div>
  {error&&<p className="share-card-note" role="alert">{error}</p>}
  <p className="share-card-note" role="status">{note}</p>
 </div>;
}
