'use client';

import {useEffect,useState, type ReactNode} from 'react';
import Image from 'next/image';
import {request, communityApi} from '../programmes/client-api';
import '../programmes/desk.css';

type Work={id:string;title:string;credit:string};
export function ReviewedGallery({children}:{children:ReactNode}) {
  const [works,setWorks]=useState<Work[]>([]);
  useEffect(()=>{
    const controller=new AbortController();
    request<Work[]>('/arena/gallery').then(items=>{if(!controller.signal.aborted)setWorks(items);}).catch(()=>{});
    return ()=>controller.abort();
  },[]);
  if(!works.length)return children;
  return <div className="gallery-wall">{works.map(work=><figure key={work.id}>
    <a href={communityApi+'/arena/gallery/'+work.id}><Image unoptimized width={900} height={900} src={communityApi+'/arena/gallery/'+work.id} alt={work.title}/></a>
    <figcaption><strong>{work.title}</strong><br/>{work.credit}</figcaption>
  </figure>)}</div>;
}
