'use client';
import { useEffect, useState } from 'react';
import { isWorkerApiMode, workerRequest } from './client-api';

type Content = {
  faqs: { category: string; question: string; answer: string }[];
  testimonials: { author_name: string; quote: string }[];
  statistics: {label:string;value:string}[];
  settings: { [key:string]:unknown; seasonal_event?: { title?: string; description?: string; image?: string; link?: string; visible?: boolean } };
};
let pending: Promise<Content> | undefined;
export function usePublishedContent() {
  const [content, setContent] = useState<Content | null>(null);
  useEffect(() => {
    if (!isWorkerApiMode()) return;
    let mounted = true;
    pending ??= workerRequest<Content>('/public/content').finally(() => { pending = undefined; });
    void pending.then(result => { if (mounted) setContent(result); }).catch(() => {});
    return () => { mounted = false; };
  }, []);
  return content;
}
