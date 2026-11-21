import type { Metadata } from 'next';
import { Home } from '@/components/Home';
import { studio } from '@/config/site';
export const metadata: Metadata = {
  alternates: {
    canonical: '/'
  },
  openGraph: {
    url: '/',
    title: studio.name,
    description: studio.positioning,
    images: ['/brand/social-card.png']
  }
};
export default function Page() {
  return <>
    <script type="application/ld+json" dangerouslySetInnerHTML={{
      __html: JSON.stringify({
        '@context': 'https://schema.org',
        '@graph': [{
          '@type': 'Organization',
          'name': studio.name,
          'url': studio.origin,
          'logo': studio.origin + '/brand/pms-logo.png',
          'email': studio.email,
          'sameAs': [studio.linkedin]
        }, {
          '@type': 'WebSite',
          'name': studio.name,
          'url': studio.origin
        }]
      })
    }} />
    <Home />
  </>;
}
