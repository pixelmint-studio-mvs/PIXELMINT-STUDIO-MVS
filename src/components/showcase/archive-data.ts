import type { MediaItem } from '@/lib/catalog-types';

export const chapters = [
  {key:'posters', label:'Posters and flyers', intro:'Campaign artwork, launches and printed announcements.'},
  {key:'thumbnails', label:'Thumbnails and socials', intro:'Cover art composed for feeds and widescreen channels.'},
  {key:'logos', label:'Logos and identity', intro:'Wordmarks, monograms and emblems from the studio.'},
  {key:'cards', label:'Visiting cards', intro:'Print identities in the palm of your hand. Flip a paired card to see its reverse.'},
  {key:'motion', label:'Motion graphics', intro:'Short films, animated marks and studio reels.'}
] as const;
export type Discipline = typeof chapters[number]['key'];
export const discipline = (item:MediaItem):Discipline => item.category==='brand' ? 'logos' : item.category;
export const commission = (slug?:string|null) => '/contact/?service=visual' + (slug ? '&ref='+encodeURIComponent(slug) : '');
export function sortArchive(items:MediaItem[],sort:string) {
  const byName=(a:MediaItem,b:MediaItem)=>a.title.localeCompare(b.title,'en',{numeric:true});
  const updated=(item:MediaItem)=> item.year ? Number.parseInt(String(item.year),10) || 0 : Number(item.modifiedAt?.slice(0,4)) || 0;
  return [...items].sort((a,b)=>{
    if (sort==='name') return byName(a,b);
    if (sort==='newest') return updated(b)-updated(a) || (b.modifiedAt || '').localeCompare(a.modifiedAt || '') || byName(a,b);
    return Number(!!b.featured)-Number(!!a.featured) || (a.order ?? Infinity)-(b.order ?? Infinity) || byName(a,b);
  });
}
