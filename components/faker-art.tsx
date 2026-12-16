/** The fake glasses, nose and moustache. On its own it goes over a mascot's face. */
export function Disguise({className=''}:{className?:string}){
 return <svg className={`ns-disguise ${className}`} viewBox="0 0 200 130" aria-hidden="true" focusable="false" strokeLinecap="round" strokeLinejoin="round">
  <path d="M100 40c10 12 21 34 19 46-2 11-36 11-38 0-2-12 9-34 19-46z" fill="#ffb199" stroke="#0b0c14" strokeWidth="7"/>
  <path d="M100 92c-9-10-32-10-44 2-7 7-18 8-27 3 5 20 29 28 49 21 11-4 18-10 22-17 4 7 11 13 22 17 20 7 44-1 49-21-9 5-20 4-27-3-12-12-35-12-44-2z" fill="#0b0c14"/>
  <g fill="rgba(255,255,255,.82)" stroke="#0b0c14" strokeWidth="11"><circle cx="54" cy="44" r="31"/><circle cx="146" cy="44" r="31"/></g>
  <path d="M85 40q15-12 30 0M23 38L6 30M177 38l17-8" fill="none" stroke="#0b0c14" strokeWidth="11"/>
  <g fill="#0b0c14"><circle cx="62" cy="46" r="10"/><circle cx="154" cy="46" r="10"/></g>
  <path d="M28 8q22-12 44-2M128 6q22-10 44 2" fill="none" stroke="#0b0c14" strokeWidth="10"/>
 </svg>;
}
/** A cinema ticket that has definitely seen the movie. */
export function FakerArt({className=''}:{className?:string}){
 return <span className={`ns-ticket ${className}`} aria-hidden="true">
  <svg viewBox="0 0 220 260" focusable="false" strokeLinecap="round" strokeLinejoin="round">
   <path d="M36 14h148a18 18 0 0 1 18 18v34a20 20 0 0 0 0 40v122a18 18 0 0 1-18 18H36a18 18 0 0 1-18-18V106a20 20 0 0 0 0-40V32a18 18 0 0 1 18-18z" fill="var(--ns-ticket)" stroke="#0b0c14" strokeWidth="9"/>
   <path d="M46 86h128" stroke="#0b0c14" strokeWidth="6" strokeDasharray="2 15"/>
   <g fill="#0b0c14"><rect x="46" y="38" width="76" height="13" rx="6.500"/><rect x="46" y="58" width="46" height="9" rx="4.500" opacity=".55"/><path d="M158 34l6 12 13 2-9 9 2 13-12-6-12 6 2-13-9-9 13-2z"/></g>
  </svg>
  <Disguise/>
 </span>;
}
