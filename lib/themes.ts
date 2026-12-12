export const themeKey='three-clues-theme';
export const themes=[
 {id:'original',name:'Original',description:'Bold white lettering, electric blue accents, and the full poster wall.'},
 {id:'premiere',name:'Classic Cinema',description:'Film-strip borders, marquee lights, gold and red velvet. Opening night.'},
 {id:'midnight',name:'Stranger Things',description:'Enter the Upside Down. Creeping vines, flickering lights, drifting spores.'},
 {id:'arena',name:'Squid Game',description:'Enter the arena. Neon ○ △ □ guards, pink and green, player 456.'},
] as const;
export type ThemeId=typeof themes[number]['id'];
export function parseTheme(value:unknown):ThemeId{return themes.some(t=>t.id===value)?value as ThemeId:'original';}
export function themeName(id:ThemeId){return themes.find(t=>t.id===id)?.name??'Original';}

/** Fired on window when the player picks a theme; ThemeTransition plays the intro, then applies it. */
export const themePickEvent='three-clues:theme-pick';
export type ThemePickDetail={theme:ThemeId};

/** Sets the active theme on <html>. Every theme style keys off html[data-cinema-theme]. */
export function applyTheme(id:ThemeId){if(typeof document!=='undefined')document.documentElement.dataset.cinemaTheme=id;}
export function readSavedTheme():ThemeId{try{return parseTheme(localStorage.getItem(themeKey));}catch{return 'original';}}

/** Runs before first paint (inlined in app/layout.tsx) so a saved theme never flashes the default look. */
export const themeBootScript=`try{var t=localStorage.getItem('${themeKey}');if(t==='premiere'||t==='midnight'||t==='arena'||t==='original')document.documentElement.dataset.cinemaTheme=t;}catch(e){}`;
