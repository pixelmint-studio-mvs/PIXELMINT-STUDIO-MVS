import type { Metadata } from 'next';
import { ComponentPreview } from '@/components/media/ComponentPreview';
import { getMedia } from '@/lib/catalog';
import '@/components/media/media.css';

export const metadata: Metadata = {title:'Media workshop',robots:{index:false,follow:false}};
export default function ComponentsPage() {
  return <ComponentPreview items={getMedia()}/>;
}
