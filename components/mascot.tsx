import {roles,type RoleId} from '@/lib/end-credits';
import {mascots,type Slot} from '@/lib/end-credits-art';

/** One of the ten End Credits roles, as a face. */
export function Mascot({id,className=''}:{id:RoleId;className?:string}){
 const r=roles[id],ink=r.ink==='#ffffff'?'#0d0a1c':r.ink,color=(s:Slot)=>s==='main'?r.bg:s==='pop'?r.pop:s==='ink'?ink:s==='white'?'#fff':'none';
 return <svg className={`ec-mascot ${className}`} viewBox="0 0 200 200" aria-hidden="true" focusable="false" strokeLinecap="round" strokeLinejoin="round">{mascots[id].map((s,i)=><path key={i} d={s.d} fill={color(s.fill)} stroke={s.stroke?color(s.stroke):undefined} strokeWidth={s.width}/>)}</svg>;
}
