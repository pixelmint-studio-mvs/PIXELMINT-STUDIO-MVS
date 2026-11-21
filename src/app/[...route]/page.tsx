import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Pages } from '@/components/Pages';
import { routes, privateRoute } from '@/config/routes';
import { studio } from '@/config/site';
import { ProgrammeShell } from '@/components/programmes/ProgrammeShell';
type Props = {
  params: Promise<{
    route: string[];
  }>;
};
export const dynamicParams = false;
export function generateStaticParams() {
  return Object.keys(routes).filter(path => path !== 'showcase').map(p => ({
    route: p.split('/')
  }));
}
export async function generateMetadata({
  params
}: Props): Promise<Metadata> {
  const path = (await params).route.join('/'),
    r = routes[path];
  if (!r) return {};
  const group=path.split('/')[0];
  const cover=group==='arena' || group==='society' ? '/programmes/'+group+'/share.webp' : '/brand/social-card.png';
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
      images: [cover]
    },
    twitter: {
      card: 'summary_large_image',
      title: r[0],
      description: r[1],
      images: [cover]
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
    {['society','arena'].includes(parts[0]) ? <ProgrammeShell path={path}><Pages path={path}/></ProgrammeShell> : <Pages path={path}/>}
  </>;
}
