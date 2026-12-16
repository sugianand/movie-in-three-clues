/** The bomb. `mood` 0 is smug, 1 is nervous, 2 is sweating. */
export function FuseBomb({mood,className=''}:{mood:0|1|2;className?:string}){
 const eye=mood===2?15:mood===1?12:10;
 return <svg className={`fz-bomb ${className}`} data-mood={mood} viewBox="0 0 220 240" aria-hidden="true" focusable="false" strokeLinecap="round" strokeLinejoin="round">
  <path className="fz-cord" d="M132 62C138 34 162 22 178 40"/>
  <g className="fz-spark"><path d="M180 12l7 18 19-6-11 17 17 11-20 3 3 20-15-13-13 15-1-20-20-2 16-12-12-16 19 4z"/><circle cx="180" cy="42" r="9"/></g>
  <path className="fz-cap" d="M94 62l10-19 42 14-5 21z"/>
  <circle className="fz-body" cx="102" cy="146" r="82"/>
  <path className="fz-shine" d="M44 124q8-34 40-44"/>
  <g className="fz-face">
   <ellipse cx="78" cy="140" rx={eye+3} ry={eye+7}/><ellipse cx="130" cy="140" rx={eye+3} ry={eye+7}/>
   <circle className="fz-pupil" cx={mood===0?82:78} cy={mood===2?136:142} r={mood===2?5:8}/><circle className="fz-pupil" cx={mood===0?134:130} cy={mood===2?136:142} r={mood===2?5:8}/>
   {mood===0&&<><path className="fz-brow" d="M62 118l26 8M146 114l-24 12"/><path className="fz-mouth" d="M82 174q26 18 46-6"/></>}
   {mood===1&&<path className="fz-mouth" d="M78 180q7-9 14 0t14 0 14 0 12-2"/>}
   {mood===2&&<><path className="fz-brow" d="M60 116l22-12M148 116l-22-12"/><ellipse className="fz-shout" cx="104" cy="184" rx="17" ry="15"/><path className="fz-sweat" d="M166 112q13 17 0 22q-13-5 0-22Z"/></>}
  </g>
 </svg>;
}
