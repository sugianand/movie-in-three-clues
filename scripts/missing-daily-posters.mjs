#!/usr/bin/env node
// Lists the Daily Premiere movies (today and the next 365 days, UTC) that have no poster,
// matched with the same lookup the Daily result uses (components/daily-result.tsx).
// Usage: node --experimental-strip-types scripts/missing-daily-posters.mjs [days] [--json]
import {readFileSync} from 'node:fs';
import {dailyDate,dailyMovie} from '../lib/daily.ts';
import {buildPosterIndex,posterSlugFor} from '../lib/poster-peek.ts';

const days=Number(process.argv.slice(2).find(a=>/^\d+$/.test(a))??365);
const index=buildPosterIndex(JSON.parse(readFileSync(new URL('../public/posters/sources.json',import.meta.url),'utf8')));
const now=Date.now(),missing=[],seen=new Set();
for(let d=0;d<=days;d++){
 const date=dailyDate(now+d*86400000),{title,year,language}=dailyMovie(date);
 const key=`${title}|${year}`;
 if(seen.has(key))continue;
 seen.add(key);
 if(!posterSlugFor(index,{title,year,region:'hollywood'}))missing.push({date,title,year,language});
}
if(process.argv.includes('--json'))console.log(JSON.stringify(missing));
else{
 for(const m of missing)console.log(`${m.date}  ${m.title} (${m.year}, ${m.language})`);
 console.log(`${missing.length} of ${seen.size} scheduled movies have no poster.`);
}
