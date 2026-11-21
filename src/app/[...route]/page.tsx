import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Pages } from '@/components/Pages';
import { routes, privateRoute } from '@/config/routes';
import { studio } from '@/config/site';
type Props = {
  params: Promise<{
    route: string[];
  }>;
};
export const dynamicParams = false;
export function generateStaticParams() {
  return Object.keys(routes).map(p => ({
    route: p.split('/')
  }));
}
export async function generateMetadata({
  params
}: Props): Promise<Metadata> {
  const path = (await params).route.join('/'),
    r = routes[path];
  if (!r) return {};
  return {
    title: r[0],
    description: r[1],
    alternates: {
      canonical: '/' + path + '/'
    },
    robots: {
      index: !privateRoute(path),
      follow: !privateRoute(path)
    },
    openGraph: {
      title: r[0],
      description: r[1],
      url: '/' + path + '/',
      images: ['/brand/social-card.png']
    },
    twitter: {
      card: 'summary_large_image',
      title: r[0],
      description: r[1],
      images: ['/brand/social-card.png']
    }
  };
}
export default async function Page({
  params
}: Props) {
  const path = (await params).route.join('/');
  if (!routes[path]) notFound();
  const parts = path.split('/');
  const breadcrumb = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [{
      '@type': 'ListItem',
      position: 1,
      name: 'Home',
      item: studio.origin
    }, ...parts.map((_, i) => {
      const p = parts.slice(0, i + 1).join('/');
      return {
        '@type': 'ListItem',
        position: i + 2,
        name: routes[p]?.[0] || parts[i],
        item: studio.origin + '/' + p + '/'
      };
    })]
  };
  return <>
    <script type="application/ld+json" dangerouslySetInnerHTML={{
      __html: JSON.stringify(breadcrumb)
    }} />
    <Pages path={path} />
  </>;
}
