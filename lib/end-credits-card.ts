// Draws the End Credits poster: a 1080x1920 PNG, the size of a phone story. Shapes and type only, no film artwork.
import {castRole,ecTop,ecTotal,gameName,roleWhy,type EcFilm} from './end-credits.ts';
import {mascots,type Slot} from './end-credits-art.ts';
import {cardUrl,fitFont} from './share-card.ts';

export const posterWidth=1080,posterHeight=1920;
const display="Unbounded,'Arial Black',system-ui,sans-serif",body="Outfit,'DM Sans',ui-sans-serif,system-ui,sans-serif";
type Ctx=CanvasRenderingContext2D;

/** Splits a role into a small opener and big lines: "The Night Shoot" is "The", then "Night", "Shoot". */
export function titleLines(name:string):{the:string;lines:string[]}{
 const [the,...rest]=name.split(' ');
 return {the,lines:rest};
}
function wrap(ctx:Ctx,text:string,max:number){
 const out:string[]=[];let line='';
 for(const w of text.split(' ')){const next=line?`${line} ${w}`:w;if(line&&ctx.measureText(next).width>max){out.push(line);line=w;}else line=next;}
 if(line)out.push(line);return out;
}
export async function renderFilmPoster(f:EcFilm):Promise<Blob>{
 const W=posterWidth,H=posterHeight,canvas=document.createElement('canvas');canvas.width=W;canvas.height=H;
 const ctx=canvas.getContext('2d');if(!ctx)throw Error('Image export is unavailable here. You can still copy the link.');
 try{await Promise.race([Promise.all([document.fonts?.load('900 64px Unbounded'),document.fonts?.load('800 30px Outfit')]),new Promise(r=>setTimeout(r,1500))]);}catch{}
 const role=castRole(f),{the,lines}=titleLines(role.name),color=(s:Slot)=>s==='main'?role.bg:s==='pop'?role.pop:s==='ink'?(role.ink==='#ffffff'?'#0d0a1c':role.ink):'#ffffff';
 const say=(s:string,y:number,font:string,fill:string,o:{spacing?:number;max?:number;start?:number;family?:string;weight?:number}={})=>{
  let face=font;
  if(o.start){const px=fitFont(p=>{ctx.font=`${o.weight??900} ${p}px ${o.family??display}`;return ctx.measureText(s).width;},o.start,o.max??W-140,20);face=`${o.weight??900} ${px}px ${o.family??display}`;}
  ctx.font=face;ctx.fillStyle=fill;ctx.textAlign='center';ctx.textBaseline='alphabetic';
  const c=ctx as Ctx&{letterSpacing?:string};if('letterSpacing' in ctx)c.letterSpacing=`${o.spacing??0}px`;
  ctx.fillText(s,W/2+(o.spacing??0)/2,y);if('letterSpacing' in ctx)c.letterSpacing='0px';
 };
 ctx.fillStyle=role.bg;ctx.fillRect(0,0,W,H);
 // Rays from behind the mascot.
 const cx=W/2,cy=600;ctx.save();ctx.translate(cx,cy);ctx.fillStyle=role.ink;ctx.globalAlpha=.08;
 for(let i=0;i<16;i++){ctx.rotate(Math.PI/8);ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(-165,-1700);ctx.lineTo(165,-1700);ctx.fill();}
 ctx.restore();
 say('A THREE CLUES PICTURE',128,`800 34px ${body}`,role.ink,{spacing:9});
 if(f.name)say(`${f.name} is`,226,'',role.ink,{start:72,max:W-200});
 // Mascot
 const size=640;ctx.save();ctx.translate(cx-size/2,cy-size/2+(f.name?40:0));ctx.scale(size/200,size/200);ctx.lineCap='round';ctx.lineJoin='round';
 for(const s of mascots[role.id]){const p=new Path2D(s.d);if(s.fill!=='none'){ctx.fillStyle=color(s.fill);ctx.fill(p);}if(s.stroke){ctx.strokeStyle=color(s.stroke);ctx.lineWidth=s.width??6;ctx.stroke(p);}}
 ctx.restore();
 // Title, as wide as each line allows
 const tall=lines.length>2?132:176;let y=1064;
 say(the,y,`900 58px ${display}`,role.ink);
 for(const l of lines){const px=fitFont(p=>{ctx.font=`900 ${p}px ${display}`;return ctx.measureText(l).width;},tall,W-130,60);y+=px*.96;say(l,y,`900 ${px}px ${display}`,role.ink,{spacing:-px*.03});}
 y+=68;ctx.font=`700 40px ${body}`;for(const l of wrap(ctx,role.line,W-220)){say(l,y,`700 40px ${body}`,role.ink);y+=50;}
 // The foot of the poster: numbers, then a billing block.
 const top=1528;ctx.fillStyle='#0b0c14';ctx.fillRect(0,top,W,H-top);
 const stats=[[String(ecTotal(f)),'GAMES'],[String(f.right),'RIGHT ANSWERS'],[String(f.level),'LEVEL']];
 stats.forEach(([v,l],i)=>{const x=200+i*340;ctx.textAlign='center';ctx.fillStyle='#fff';const px=fitFont(p=>{ctx.font=`900 ${p}px ${display}`;return ctx.measureText(v).width;},84,290,30);ctx.font=`900 ${px}px ${display}`;ctx.fillText(v,x,top+122);ctx.font=`800 24px ${body}`;ctx.fillStyle='rgba(255,255,255,.8)';ctx.fillText(l,x,top+164);});
 const games=ecTop(f).map(t=>gameName(t.id)),bill=`${roleWhy(f,role.id)}. Directed by ${games[0]}${games.length>1?`, with ${games.slice(1,4).join(', ')}`:''}.`;
 ctx.font=`600 27px ${body}`;wrap(ctx,bill,W-160).slice(0,2).forEach((l,i)=>say(l,top+226+i*36,`600 27px ${body}`,'rgba(255,255,255,.86)'));
 say(cardUrl,H-58,`800 34px ${body}`,role.pop==='#3a1fd1'||role.pop==='#7a2bff'?role.bg:role.pop,{spacing:1});
 return new Promise((done,fail)=>canvas.toBlob(b=>b?done(b):fail(Error('Image export failed. You can still copy the link.')),'image/png'));
}
