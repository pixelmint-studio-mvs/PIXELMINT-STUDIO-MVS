'use client';
import dynamic from 'next/dynamic';
import { usePathname } from 'next/navigation';
import type { MediaItem } from '@/lib/catalog-types';
const ProjectIntro=dynamic(()=>import('../media/ProjectIntro').then(module=>module.ProjectIntro),{ssr:false});
export function EntryArt({titles,sting}:{titles:Record<string,string>;sting?:MediaItem}) {
  const path=(usePathname()||'/').replace(/^\/|\/$/g,'');
  const group=path.split('/')[0];
  const world=group==='arena' || group==='society'?group:'studio';
  const entry=world!=='studio'?world:path;
  const title=titles[entry];
  return title ? <ProjectIntro key={entry} world={world} title={title} sting={world==='studio'?sting:undefined}/> : null;
}
