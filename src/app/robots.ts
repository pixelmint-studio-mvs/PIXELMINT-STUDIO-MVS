import type { MetadataRoute } from 'next';
import { studio } from '@/config/site';
export const dynamic = 'force-static';
export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: '*',
      allow: '/',
      disallow: ['/society/portal', '/society/status', '/society/exam', '/society/register', '/arena/register', '/arena/submit']
    },
    sitemap: studio.origin + '/sitemap.xml'
  };
}
