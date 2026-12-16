// Draws a finished Hot Takes bracket onto a 1080x1350 PNG: the winner up top, the whole bracket below. Posters are same-origin files, so the canvas stays exportable.
import {posterUrl} from './poster-peek.ts';
import {cardHeight,cardUrl,cardWidth,fitFont} from './share-card.ts';
import {nodesOf,roundsIn,winnerOf,type Take} from './takes.ts';
import {wmBank} from './warmer.ts';

const display="Unbounded,'Arial Black',system-ui,sans-serif",body="Outfit,'DM Sans',ui-sans-serif,system-ui,sans-serif",lime='#c6ff3d';
type Ctx=CanvasRenderingContext2D;
const load=(src:string)=>new Promise<HTMLImageElement|null>(done=>{const i=new Image();i.onload=()=>done(i);i.onerror=()=>done(null);i.src=src;});
const box=(ctx:Ctx,x:number,y:number,w:number,h:number,r:number)=>{ctx.beginPath();ctx.roundRect(x,y,w,h,r);};

function poster(ctx:Ctx,img:HTMLImageElement|null|undefined,title:string,cx:number,cy:number,w:number,ring:string,line:number,dim=false){
 const h=w*1.5,x=cx-w/2,y=cy-h/2,r=w*.09;
 ctx.save();box(ctx,x-line,y-line,w+line*2,h+line*2,r+line);ctx.fillStyle=ring;ctx.fill();box(ctx,x,y,w,h,r);ctx.clip();ctx.fillStyle='#3d2a7a';ctx.fillRect(x,y,w,h);
 if(img)ctx.drawImage(img,x,y,w,h);
 else{ctx.fillStyle='#fff';ctx.textAlign='center';ctx.font=`800 ${Math.max(9,w*.14)}px ${body}`;ctx.fillText(title,cx,cy,w*.9);}
 if(dim){ctx.fillStyle='rgba(8,8,24,.62)';ctx.fillRect(x,y,w,h);}
 ctx.restore();
}
export async function renderTakePng(t:Take,slugs:ReadonlyMap<number,string>):Promise<Blob>{
 const W=cardWidth,H=cardHeight,canvas=document.createElement('canvas');canvas.width=W;canvas.height=H;
 const ctx=canvas.getContext('2d'),win=winnerOf(t.line,t.picks);if(!ctx||win===null)throw Error('Image export is unavailable here.');
 const art=new Map<number,HTMLImageElement|null>();
 await Promise.all([...t.line.map(async id=>{const s=slugs.get(id);art.set(id,s?await load(posterUrl(s)):null);}),Promise.race([Promise.all([document.fonts?.load('900 64px Unbounded'),document.fonts?.load('800 30px Outfit')]).catch(()=>{}),new Promise(r=>setTimeout(r,1500))])]);
 const bg=ctx.createLinearGradient(0,0,W,H);bg.addColorStop(0,'#2a0f4d');bg.addColorStop(.5,'#14102f');bg.addColorStop(1,'#0a1630');ctx.fillStyle=bg;ctx.fillRect(0,0,W,H);
 ctx.save();ctx.translate(W/2,420);
 for(let i=0;i<20;i++){ctx.rotate(Math.PI/10);const g=ctx.createLinearGradient(0,0,0,-860),c=['255,79,139','255,210,63','168,85,247'][i%3];g.addColorStop(0,`rgba(${c},.5)`);g.addColorStop(1,`rgba(${c},0)`);ctx.fillStyle=g;ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(-66,-860);ctx.lineTo(66,-860);ctx.fill();}
 ctx.restore();
 ctx.textAlign='center';ctx.textBaseline='alphabetic';ctx.fillStyle='#fff';
 const head=t.name?`${t.name}’s hot take`:'My hot take',hp=fitFont(px=>{ctx.font=`900 ${px}px ${display}`;return ctx.measureText(head).width;},66,W-120,30);
 ctx.font=`900 ${hp}px ${display}`;ctx.fillText(head,W/2,118);
 poster(ctx,art.get(win),wmBank[win].title,W/2,390,268,lime,10);
 const name=wmBank[win].title,np=fitFont(px=>{ctx.font=`900 ${px}px ${display}`;return ctx.measureText(name).width;},52,W-120,24);
 ctx.font=`900 ${np}px ${display}`;ctx.fillStyle=lime;ctx.fillText(name,W/2,672);
 // The bracket: two halves that meet under the winner.
 const top=716,high=496,rounds=roundsIn(t.line.length),col=(W-100)/(rounds*2),rows=t.line.length/2,nodes=nodesOf(t.line,t.picks).filter(n=>n.side!==0);
 const at=(n:typeof nodes[number])=>({x:n.side<0?50+col*(n.round+.5):W-50-col*(n.round+.5),y:top+n.y*high,w:Math.min(col*.8,high/rows*.86/1.5*1.42**n.round)});
 ctx.lineWidth=4;ctx.lineJoin='round';
 for(const lit of [false,true])for(const n of nodes){
  const next=nodes.find(x=>x.round===n.round+1&&x.i===n.i>>1);if(!next||(n.id===win)!==lit)continue;
  const a=at(n),b=at(next),mid=(a.x+b.x)/2;ctx.strokeStyle=lit?lime:'rgba(255,255,255,.28)';ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(mid,a.y);ctx.lineTo(mid,b.y);ctx.lineTo(b.x,b.y);ctx.stroke();
 }
 for(const n of nodes){const p=at(n);poster(ctx,art.get(n.id),wmBank[n.id].title,p.x,p.y,p.w,n.id===win?lime:'rgba(255,255,255,.55)',n.id===win?4:2,n.out);}
 ctx.fillStyle=lime;box(ctx,80,1240,W-160,60,20);ctx.fill();ctx.fillStyle='#0b0c14';ctx.textAlign='center';
 const foot=`Argue with me  ·  ${cardUrl}`;ctx.font=`800 28px ${body}`;ctx.fillText(foot,W/2,1280);
 ctx.font=`600 20px ${body}`;ctx.fillStyle='rgba(255,255,255,.8)';ctx.fillText('Posters from TMDB',W/2,1328);
 return new Promise((done,fail)=>canvas.toBlob(b=>b?done(b):fail(Error('Image export failed.')),'image/png'));
}
