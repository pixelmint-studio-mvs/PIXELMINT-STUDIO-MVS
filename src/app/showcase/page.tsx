import type { Metadata } from 'next';
import { getMedia } from '@/lib/catalog';
import { Showcase } from '@/components/showcase/Showcase';
import { studio } from '@/config/site';
import '@/components/media/media.css';
import '@/components/showcase/showcase.css';

const title='The Design Archive';
const description='Explore posters, social covers, visual identities, visiting cards and motion graphics by PixelMint Studio MVS.';
export function generateMetadata():Metadata {
  const cover=getMedia({category:'posters',featured:true,limit:1})[0]?.social || '/brand/social-card.png';
  return {title,description,alternates:{canonical:'/showcase/'},
    openGraph:{title,description,url:'/showcase/',images:[cover]},twitter:{card:'summary_large_image',title,description,images:[cover]}};
}
export default function ShowcasePage() {
  const items=getMedia();
  const breadcrumb={'@context':'https://schema.org','@type':'BreadcrumbList',itemListElement:[
    {'@type':'ListItem',position:1,name:'Home',item:studio.origin+'/'},
    {'@type':'ListItem',position:2,name:title,item:studio.origin+'/showcase/'}
  ]};
  return <><script type="application/ld+json" dangerouslySetInnerHTML={{__html:JSON.stringify(breadcrumb).replace(/</g,'\\u003c')}}/><Showcase items={items}/></>;
}
