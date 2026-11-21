'use client';
import { useEffect, useState } from 'react';

export function useIntakeStatus(group:'arena'|'society', publishedOpen:boolean) {
  const [open,setOpen]=useState(publishedOpen);
  useEffect(()=>{
    const controller=new AbortController();
    const base=process.env.NEXT_PUBLIC_COMMUNITY_API || '/api/community';
    async function read() {
      try {
        const response=await fetch(base+'/'+group+'/catalog',{signal:controller.signal,cache:'no-store'});
        if(!response.ok)return;
        const catalog:unknown=await response.json();
        if(Array.isArray(catalog) && !controller.signal.aborted)setOpen(catalog.length>0);
      } catch { /* Static hosts use the published intake status. */ }
    }
    void read();
    return ()=>controller.abort();
  },[group]);
  return open;
}
