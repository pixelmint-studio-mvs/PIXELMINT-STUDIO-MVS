import Link from 'next/link';
import Image from 'next/image';
import { Globe } from 'lucide-react';
import { projects } from '@/config/projects';

export function SelectedSites() {
  return <section className="edition-work" id="selected-work"><div className="wrap">
    <div className="edition-heading"><div><span className="edition-kicker"><i className="edition-mark" aria-hidden="true" /> Selected work</span>
      <h2>Out in the <em>world.</em></h2></div>
      <Link href="/work" className="edition-text-link">View all projects</Link>
    </div>
    <div className="sites-grid">{projects.filter(p => p.gallery).map(p => <article className={'site-profile site-' + p.slug} key={p.slug}>
      <Link className="site-preview" href={'/work/' + p.slug} aria-label={'Open the ' + p.name + ' case study'}>
        <div className="browser-frame"><div className="browser-chrome"><span aria-hidden="true">● ● ●</span><span>{new URL(p.url!).hostname.replace(/^www\./,'')}</span></div>
          <picture><source media="(max-width: 700px)" srcSet={'/' + p.media!.replace('.webp','-small.webp')} />
            <Image alt={p.name + ' live website home screen'} src={'/' + p.media} width={p.slug === 'ss-builders' ? 1031 : 1432} height={895} /></picture>
        </div>
      </Link>
      <div className="project-caption"><div><span className="edition-kicker">{p.discipline}</span><h3><Link href={'/work/' + p.slug}>{p.name}</Link></h3></div>
        <a className="site-exit" aria-label={'Visit ' + p.name + ' website'} href={p.url} target="_blank" rel="noreferrer"><Globe size={17} /> Live site</a></div>
      <p>{p.description}</p>
    </article>)}</div>
  </div></section>;
}
