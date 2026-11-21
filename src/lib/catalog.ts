import manifest from '../../content/media.manifest.json';
import type { MediaCategory, MediaItem } from './catalog-types';

type RecordItem = MediaItem & {hidden?: boolean; clientApproved?: boolean};
const catalog = manifest.items as unknown as RecordItem[];
const publicFields = [
  'id','slug','title','category','kind','role','subcategory','width','height','aspect','orientation',
  'duration','luminance','dominantColor','blurDataURL','srcset','poster','preview','mp4','webm','sting',
  'roundel','accent','social','pairWith','caption','client','year','tools','tags','brief','beforeAfter','featured','order','modifiedAt','arena','society'
] as const;
export function getMedia({ category, featured, limit, role }: {
  category?: MediaCategory; featured?: boolean; limit?: number; role?: string;
} = {}): MediaItem[] {
  const selected = catalog.filter(item => !item.hidden && item.clientApproved !== false
    && (!category || item.category === category) && (featured === undefined || !!item.featured === featured)
    && (!role || item.role === role));
  selected.sort((a,b) => (a.order ?? Infinity) - (b.order ?? Infinity) || a.title.localeCompare(b.title,'en'));
  return selected.slice(0,limit).map(item => ({
    ...Object.fromEntries(publicFields.filter(key => item[key] !== undefined).map(key => [key,item[key]])),
    alt: item.alt || item.title + ' · ' + item.category
  } as MediaItem));
}
