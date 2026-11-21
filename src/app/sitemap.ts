import type { MetadataRoute } from 'next';
import { routes, privateRoute } from '@/config/routes';
import { studio } from '@/config/site';
export const dynamic = 'force-static';
export default function sitemap(): MetadataRoute.Sitemap {
  return ['', ...Object.keys(routes).filter(p => !privateRoute(p))].map(p => ({
    url: studio.origin + '/' + (p ? p + '/' : '')
  }));
}
