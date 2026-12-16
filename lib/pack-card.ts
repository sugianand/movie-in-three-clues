// Draws pulled poster cards onto a 1080x1350 PNG. Posters are same-origin files, so the canvas stays exportable.
import {cardHeight,cardUrl,cardWidth,fitFont} from './share-card.ts';
import {pkFinishes,type PkFinish} from './packs.ts';
import {posterUrl} from './poster-peek.ts';

export type PkShot={slug:string;title:string;finish:PkFinish};
const display="Unbounded,'Arial Black',system-ui,sans-serif",body="Outfit,'DM Sans',ui-sans-serif,system-ui,sans-serif";
const frames:readonly (readonly string[])[]=[['#8d93ad','#4a4f68'],['#22d3ee','#a855f7','#ff2bd6'],['#7df9ff','#c6ff6b','#ffe27a','#ff8ad8','#9a8bff'],['#fff3b0','#ffc93c','#b9770e','#ffe680']];
type Ctx=CanvasRenderingContext2D;
const load=(src:string)=>new Promise<HTMLImageElement|null>(done=>{const i=new Image();i.onload=()=>done(i);i.onerror=()=>done(null);i.src=src;});
const box=(ctx:Ctx,x:number,y:number,w:number,h:number,r:number)=>{ctx.beginPath();ctx.roundRect(x,y,w,h,r);};
const spread=(g:CanvasGradient,colors:readonly string[])=>{colors.forEach((c,i)=>g.addColorStop(i/(colors.length-1),c));return g;};

function drawCard(ctx:Ctx,img:HTMLImageElement|null,s:PkShot,cx:number,cy:number,w:number,turn:number){
 const h=w*1.5,pad=w*.035;
 ctx.save();ctx.translate(cx,cy);ctx.rotate(turn*Math.PI/180);ctx.translate(-w/2,-h/2);
 ctx.shadowColor=s.finish===3?'rgba(255,201,60,.65)':s.finish===2?'rgba(125,249,255,.5)':'rgba(0,0,0,.7)';ctx.shadowBlur=w*.12;ctx.shadowOffsetY=w*.03;
 ctx.fillStyle=spread(ctx.createLinearGradient(0,0,w,h),frames[s.finish]);box(ctx,0,0,w,h,w*.065);ctx.fill();
 ctx.shadowColor='transparent';box(ctx,pad,pad,w-pad*2,h-pad*2,w*.045);ctx.save();ctx.clip();
 ctx.fillStyle='#12131f';ctx.fillRect(0,0,w,h);if(img)ctx.drawImage(img,pad,pad,w-pad*2,h-pad*2);
 if(s.finish>=2){ // the same diagonal foil the cards have on screen
  ctx.globalCompositeOperation='overlay';ctx.globalAlpha=.55;
  ctx.fillStyle=spread(ctx.createLinearGradient(0,h*.1,w,h*.9),s.finish===3?['#ffb300','#fff7c9','#c98200','#fff0a0','#ffb300']:['#00e5ff','#ff4fd8','#fff27a','#6bffb0','#8f7bff','#00e5ff']);ctx.fillRect(0,0,w,h);
 }
 ctx.restore();ctx.restore();
}

export async function renderPullPng(shots:readonly PkShot[],headline:string,line:string):Promise<Blob>{
 const W=cardWidth,H=cardHeight,canvas=document.createElement('canvas');canvas.width=W;canvas.height=H;
 const ctx=canvas.getContext('2d');if(!ctx||!shots.length)throw Error('Image export is unavailable here.');
 const order=[...shots].sort((a,b)=>b.finish-a.finish).slice(0,5);
 const [images]=await Promise.all([Promise.all(order.map(s=>load(posterUrl(s.slug)))),Promise.race([Promise.all([document.fonts?.load('900 64px Unbounded'),document.fonts?.load('800 30px Outfit')]).catch(()=>{}),new Promise(r=>setTimeout(r,1500))])]);
 ctx.fillStyle=spread(ctx.createLinearGradient(0,0,W,H),['#0b0d1a','#1a0f35','#0a1630']);ctx.fillRect(0,0,W,H);
 // Light rays behind the best card, in its own colours.
 const rays=frames[order[0].finish];ctx.save();ctx.translate(W/2,730);
 for(let i=0;i<18;i++){ctx.rotate(Math.PI/9);const g=ctx.createLinearGradient(0,0,0,-900);g.addColorStop(0,`${rays[i%rays.length]}66`);g.addColorStop(1,`${rays[i%rays.length]}00`);ctx.fillStyle=g;ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(-74,-900);ctx.lineTo(74,-900);ctx.fill();}
 ctx.restore();
 const places=[[0,0,0,520],[-250,30,-10,370],[250,30,10,370],[-318,170,-19,270],[318,170,19,270]];
 for(let i=order.length-1;i>=0;i--){const [dx,dy,turn,w]=places[i];drawCard(ctx,images[i],order[i],W/2+dx,730+dy,w,turn);}
 ctx.textAlign='center';ctx.textBaseline='alphabetic';ctx.fillStyle='#fff';
 const big=fitFont(px=>{ctx.font=`900 ${px}px ${display}`;return ctx.measureText(headline).width;},92,W-120,34);ctx.font=`900 ${big}px ${display}`;ctx.fillText(headline,W/2,168);
 const small=fitFont(px=>{ctx.font=`700 ${px}px ${body}`;return ctx.measureText(line).width;},40,W-140,22);ctx.font=`700 ${small}px ${body}`;ctx.fillStyle='rgba(255,255,255,.88)';ctx.fillText(line,W/2,236);
 ctx.fillStyle=spread(ctx.createLinearGradient(80,0,W-80,0),['#22d3ee','#3d63f5','#a855f7']);box(ctx,80,1232,W-160,60,20);ctx.fill();
 ctx.font=`800 27px ${body}`;ctx.fillStyle='#fff';ctx.fillText(`Three Clues  ·  ${cardUrl}`,W/2,1271);
 ctx.font=`600 20px ${body}`;ctx.fillStyle='rgba(255,255,255,.75)';ctx.fillText('Posters from TMDB',W/2,1322);
 return new Promise((done,fail)=>canvas.toBlob(b=>b?done(b):fail(Error('Image export failed.')),'image/png'));
}
export const pullAlt=(shots:readonly PkShot[])=>shots.map(s=>`${s.title}, ${pkFinishes[s.finish].name}`).join('; ');
