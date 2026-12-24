'use client';
import {useState,useSyncExternalStore,type ReactNode} from 'react';
import {ChevronDown} from 'lucide-react';

const query='(max-width:560px)';
function subscribe(changed:()=>void){const media=window.matchMedia(query);media.addEventListener('change',changed);return()=>media.removeEventListener('change',changed);}

/**
 * A secondary part of the results page. On phones it starts closed behind its title; elsewhere
 * (and whenever `active` is false) it is simply there. The content stays mounted either way, so
 * anything that records the match on arrival still does.
 */
export function ResultFold({title,active=true,children}:{title:string;active?:boolean;children:ReactNode}){
 const phone=useSyncExternalStore(subscribe,()=>window.matchMedia(query).matches,()=>false),[open,setOpen]=useState(false),folds=phone&&active;
 return <details className="result-fold" data-folds={folds} open={!folds||open} onToggle={e=>{if(folds)setOpen(e.currentTarget.open);}}>
  <summary>{title}<ChevronDown size={18} aria-hidden="true"/></summary>
  <div className="result-fold-body">{children}</div>
 </details>;
}
