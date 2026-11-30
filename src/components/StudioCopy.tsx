'use client';
import type { ReactNode } from 'react';
import { usePathname } from 'next/navigation';
import { usePublishedContent } from './programmes/published-content';
export function StudioCopy({slot,children}:{slot:string;children:ReactNode}) {
  const path = usePathname().split('/').filter(Boolean).join('_') || 'home';
  const content = usePublishedContent();
  const copy = content?.settings['copy_'+path+'_'+slot];
  return <>{typeof copy === 'string' && copy.trim() ? copy : children}</>;
}
