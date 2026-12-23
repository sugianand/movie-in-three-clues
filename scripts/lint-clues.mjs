// Clue linter for every title in the bank. Run: node --experimental-strip-types scripts/lint-clues.mjs [--verbose] [--type=leak-title]
import {fileURLToPath} from 'node:url';

export const HINT=/\s*Title hint:\s*(.*)$/;
export const CLUE_MIN=20,CLUE_MAX=200;

// Wording every generated first clue shares (including its genre), so it says nothing about one title.
const TEMPLATE=/^This \d{4} .*? (?:film|series|show) includes|\bin its cast\b/g;

export const fold=s=>s.normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase();
export const words=s=>fold(s).replace(/[’']s\b/g,'').replace(/[’']/g,'').match(/[a-z0-9]+/g)??[];
// Words that sit in titles without identifying them.
const common=new Set(('a an and are as at be by for from i in is it its my no not of off on or so the to up we with you your his her our ' +
 'all one two three man men woman girl boy day night life love story part chapter vol volume movie film season rise return ' +
 'part1 1 2 3 4 5 6 7 8 9 american new into').split(' '));
// Capitalised words that place a story without giving it away.
const ordinary=new Set('American English Indian British Mughal Rajput Mumbai London Paris Delhi Christmas Earth New York Japan Korea Italian French German Spanish Pakistan Pakistani Sikh Muslim'.split(' '));
const titleWords=title=>words(title).filter(w=>w.length>=3&&!common.has(w));
const same=(a,b)=>a===b||a===`${b}s`||b===`${a}s`;
const phraseIn=(text,phrase)=>` ${words(text).join(' ')} `.includes(` ${words(phrase).join(' ')} `);

/** Title or alias spelled out in full. Very short or everyday one-word titles ("Up", "Her") need the same capitals. */
export function namesTitle(m,text){
 for(const name of [m.title,...m.aliases]){
  const w=words(name);
  if(!w.length)continue;
  if(w.length===1&&(w[0].length<=3||common.has(w[0]))){
   const bare=name.replace(/[^\p{L}\p{N}]/gu,'');
   if(bare.length>=2&&new RegExp(`(?<![\\p{L}\\p{N}])${bare}(?![\\p{L}\\p{N}])`,'u').test(text.replace(/(^|[.!?]\s+)\p{Lu}/gu,s=>s.toLowerCase())))return name;
  }else if(phraseIn(text,name))return name;
 }
 return null;
}

/** The first distinctive title word found in the text, or null. */
export function leakedWord(m,text){
 const said=words(text);
 return titleWords(m.title).find(t=>said.some(w=>same(w,t)))??null;
}

function maskIssues(m,mask){
 const issues=[];
 const shape=s=>s.replace(/[\p{L}\p{N}]/gu,'x').replace(/_/g,'x');
 if(shape(mask)!==shape(m.title)&&mask!==m.title)issues.push(['mask-malformed',`hint "${mask}" does not match the title shape`]);
 if(/[^\x00-\x7F]/.test(mask.replace(/[’·–—…]/g,'')))issues.push(['mask-malformed',`hint "${mask}" leaves accented letters unmasked`]);
 const total=(m.title.match(/[\p{L}\p{N}]/gu)??[]).length,hidden=(mask.match(/_/g)??[]).length;
 if(!hidden&&total>1)issues.push(['mask-reveals',`hint "${mask}" hides nothing`]);
 else if(total>=5&&hidden/total<.34&&words(m.title).length===1)issues.push(['mask-reveals',`hint "${mask}" shows most of the title`]);
 return issues;
}

function formatIssues(clue){
 const prose=clue.replace(HINT,'').trim();
 const out=[];
 if(/(?<!\.)\.\.(?!\.)/.test(prose))out.push('doubled full stop');
 if(/\s{2,}|\s[,.;:!?](?!\.)/.test(prose))out.push('stray space');
 if(!/^[\p{Lu}\p{N}“"‘'(]/u.test(prose))out.push('does not start with a capital');
 if(!/[.!?…][”"’')]?$/.test(prose))out.push('no end punctuation');
 if(/\b(undefined|null|NaN)\b|\[object/.test(prose))out.push('placeholder text');
 if(/\b(\p{L}+) \/ (\p{L}+) (film|series)\b/u.test(prose))out.push('raw genre list');
 const directors=/directed by (.+?), and featuring/i.exec(prose)?.[1];
 if(directors?.includes(',')&&!/ and /.test(directors))out.push('director list without "and"');
 return out;
}

/**
 * Returns {title, year, region, clue (1-3, or 0 for the whole title), type, detail} for every problem.
 * `castOnly` marks titles whose first clue has no plot line: it is information for the owner, not a failure.
 */
export function lintClues(movies){
 const issues=[],seen=new Map();
 for(const [index,m] of movies.entries()){
  const add=(clue,type,detail)=>issues.push({index,title:m.title,year:m.year,region:m.region,clue,type,detail});
  if(!Array.isArray(m.clues)||m.clues.length!==3){add(0,'count','needs exactly three clues');continue;}
  m.clues.forEach((raw,i)=>{
   const n=i+1,mask=HINT.exec(raw)?.[1],prose=raw.replace(HINT,'').trim();
   if(prose.length<CLUE_MIN)add(n,'too-short',prose);
   if(raw.length>CLUE_MAX)add(n,'too-long',`${raw.length} characters`);
   for(const detail of formatIssues(raw))add(n,'format',`${detail}: ${prose}`);
   if(mask!==undefined){
    if(n!==3)add(n,'order','title hint before the last clue');
    for(const [type,detail] of maskIssues(m,mask))add(n,type,detail);
   }
   const name=namesTitle(m,prose);
   if(name)add(n,'leak-title',`says "${name}": ${prose}`);
   else if(n<3){const word=leakedWord(m,prose.replace(TEMPLATE,' '));if(word)add(n,'leak-title',`says "${word}": ${prose}`);}
   else{const all=words(m.title).filter(w=>w.length>1&&!/^(a|an|the|of|in|to|and)$/.test(w)),said=words(prose);if(all.length&&all.every(t=>said.some(w=>same(w,t))))add(n,'leak-title',`uses every word of the title: ${prose}`);}
   const stated=/^(?:Released in|This) (\d{4})\b/.exec(prose);
   if(stated&&Number(stated[1])!==m.year)add(n,'year-mismatch',`says ${stated[1]}, stored year is ${m.year}`);
   if(m.region==='tv'&&/\bthis (\w+ )?(film|movie)\b|\bdirected by\b|^Released in/i.test(prose))add(n,'tv-as-movie',prose);
   const key=fold(raw).trim();
   const other=seen.get(key);
   if(other!==undefined&&other!==index)add(n,'duplicate',`same text as ${movies[other].title}`);
   else seen.set(key,index);
  });
  // A name in the first clue that the last clue also leans on makes the hardest clue the giveaway.
  if(!/^This \d{4} /.test(m.clues[0])){
   const shared=[...m.clues[0].matchAll(/(?<=[\p{Ll},;] )\p{Lu}\p{Ll}{2,}/gu)].map(x=>x[0]).filter(name=>!ordinary.has(name)&&words(m.clues[2].replace(HINT,'')).includes(words(name)[0]));
   if(shared.length)add(1,'order',`clue 1 already names ${shared.join(', ')}`);
  }
  // "Featuring X" in clue 2 followed by "cast includes Y and X" in clue 3 adds little and repeats a name.
  const featured=/and featuring (.+?)\.?$/.exec(m.clues[1])?.[1];
  if(featured&&m.clues[2].includes(featured))add(3,'repeated-name',`${featured} is already in clue 2`);
  if(/^The cast includes /.test(m.clues[2])&&/ (film|series) includes .+ in its cast/.test(m.clues[0])&&!HINT.test(m.clues[2]))add(3,'order','clue 3 is no easier than clue 1');
  if(/^This \d{4} .+ (film|series) includes /.test(m.clues[0]))add(1,'cast-only',m.clues[0]);
 }
 // Near-duplicate plot lines on different titles make a round ambiguous.
 const plots=movies.flatMap((m,index)=>[0,1].flatMap(i=>/^(Released in |This \d{4} )/.test(m.clues[i])?[]:[{index,clue:i+1,set:new Set(words(m.clues[i]).filter(w=>w.length>3))}])).filter(p=>p.set.size>=4);
 for(let a=0;a<plots.length;a++)for(let b=a+1;b<plots.length;b++){
  const x=plots[a],y=plots[b];
  if(x.index===y.index)continue;
  let both=0;for(const w of x.set)if(y.set.has(w))both++;
  if(both/(x.set.size+y.set.size-both)>=.7){const m=movies[y.index];issues.push({index:y.index,title:m.title,year:m.year,region:m.region,clue:y.clue,type:'near-duplicate',detail:`close to ${movies[x.index].title}`});}
 }
 return issues;
}

export const INFO_TYPES=new Set(['cast-only']);

if(process.argv[1]===fileURLToPath(import.meta.url)){
 const {movies,activeMovieIds}=await import('../lib/game.ts');
 const issues=lintClues(movies),active=new Set(activeMovieIds),only=process.argv.find(a=>a.startsWith('--type='))?.slice(7);
 const pools={Mixed:m=>m.region!=='tv',Hollywood:m=>m.region==='hollywood',Indian:m=>m.region==='indian',TV:m=>m.region==='tv'};
 const types=[...new Set(issues.map(i=>i.type))].sort();
 const table={};
 for(const type of types){
  const rows=issues.filter(i=>i.type===type);
  table[type]={...Object.fromEntries(Object.entries(pools).map(([name,test])=>[name,rows.filter(i=>active.has(i.index)&&test(i)).length])),'other modes':rows.filter(i=>!active.has(i.index)).length,total:rows.length};
 }
 console.log(`Linted ${movies.length} titles (${active.size} in the match pools). "Mixed" is Hollywood plus Indian.`);
 console.table(table);
 console.log(`${issues.filter(i=>!INFO_TYPES.has(i.type)).length} problems, ${issues.filter(i=>INFO_TYPES.has(i.type)).length} notes (no plot line yet).`);
 if(process.argv.includes('--verbose')||only)for(const i of issues)if(only?i.type===only:!INFO_TYPES.has(i.type))console.log(`${i.type}\t#${i.index} ${i.title} (${i.year}) clue ${i.clue}: ${i.detail}`);
}
