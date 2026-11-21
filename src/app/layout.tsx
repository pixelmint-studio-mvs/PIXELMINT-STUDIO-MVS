import type { Metadata, Viewport } from 'next';
import './globals.css';
import './interior.css';
import './editorial.css';
import { studio } from '@/config/site';
import { Header, Footer } from '@/components/Chrome';
import { SiteWorld } from '@/components/media/SiteWorld';
import { StudioSting } from '@/components/media/StudioSting';
import { getMedia } from '@/lib/catalog';
import { routes } from '@/config/routes';
import { EntryArt } from '@/components/programmes/EntryArt';
export const metadata: Metadata = {
  metadataBase: new URL(studio.origin),
  title: {
    default: 'PixelMint Studio MVS — Media & Visual Systems',
    template: '%s | PixelMint Studio MVS'
  },
  description: studio.positioning,
  icons: {
    icon: '/brand/favicon.png',
    apple: '/brand/apple-touch-icon.png'
  },
  openGraph: {
    siteName: studio.name,
    type: 'website',
    images: [{
      url: '/brand/social-card.png',
      width: 1200,
      height: 630
    }]
  },
  twitter: {
    card: 'summary_large_image',
    images: ['/brand/social-card.png']
  }
};
export const viewport: Viewport = {
  themeColor: '#0b0b0c',
  width: 'device-width',
  initialScale: 1
};
export default function Layout({
  children
}: {
  children: React.ReactNode;
}) {
  const [sting] = getMedia({role: 'studio-sting', limit: 1});
  return <html lang="en" data-scroll-behavior="smooth">
    <body id="top">
      <SiteWorld>
      <a className="skip" href="#main">Skip to content</a>
      <Header />
      <EntryArt sting={sting} titles={Object.fromEntries(Object.entries(routes).filter(([path])=>path.startsWith('work/') || ['arena','society','showcase'].includes(path)).map(([path,[title]])=>[path,title]))}/>
      {sting?.sting && sting.poster && <StudioSting src={sting.sting} poster={sting.poster} intro />}
      <main id="main">{children}</main>
      <Footer />
      </SiteWorld>
    </body>
  </html>;
}
