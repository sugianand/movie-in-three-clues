// Decides whether a typed title names a film. Players write the same title many ways
// ("Rick & Morty", "Iron Man III", "Toy Story three"), and none of those should cost a clue.
const numberTokens:Record<string,string>={one:'1',two:'2',three:'3',four:'4',five:'5',six:'6',seven:'7',eight:'8',nine:'9',ten:'10',eleven:'11',twelve:'12',ii:'2',iii:'3',iv:'4',v:'5',vi:'6',vii:'7',viii:'8',ix:'9'};
type TitleKey={
 /** Letters and digits only, without a leading "the". */
 plain:string;
 /** Same, with number words and Roman numerals written as digits. */
 numbered:string;
 digits:string;
};
const digitsIn=(value:string)=>(value.match(/\d+/g)??[]).join(',');
const withoutArticle=(value:string)=>value.replace(/^the(?=.)/,'');
export function titleKey(title:string):TitleKey{
 const words=title.toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g,'').replace(/&/g,' and ').split(/[^a-z0-9]+/).filter(Boolean);
 // The first word is never a numeral suffix, so "V for Vendetta" keeps its letter.
 const numbers=words.map((word,i)=>i===0&&word==='v'?word:numberTokens[word]??word);
 const numbered=withoutArticle(numbers.join(''));
 return {plain:withoutArticle(words.join('')),numbered,digits:digitsIn(numbered)};
}
export function sameTitle(a:TitleKey,b:TitleKey){return a.plain!==''&&(a.plain===b.plain||a.numbered===b.numbered);}
function distance(a:string,b:string){let row=Array.from({length:b.length+1},(_,i)=>i);for(let i=1;i<=a.length;i++){const next=[i];for(let j=1;j<=b.length;j++)next[j]=Math.min(next[j-1]+1,row[j]+1,row[j-1]+(a[i-1]===b[j-1]?0:1));row=next;}return row[b.length];}
const closeEnough=(guess:string,answer:string)=>answer.length>=5&&distance(guess,answer)<=(answer.length>=12?2:1);
/** A small typo, but never a different number: "Back to the Future II" is not a misspelled original. */
export function nearTitle(guess:TitleKey,answer:TitleKey){
 if(guess.digits===answer.digits)return closeEnough(guess.numbered,answer.numbered)||closeEnough(guess.plain,answer.plain);
 // A misspelled or run-together number word ("Brooklyn Nin-Nine") reads as fewer numbers, not a
 // different one, so compare the letters as typed. Written digits still have to agree.
 return guess.digits.length<answer.digits.length&&digitsIn(guess.plain)===digitsIn(answer.plain)&&closeEnough(guess.plain,answer.plain);
}
