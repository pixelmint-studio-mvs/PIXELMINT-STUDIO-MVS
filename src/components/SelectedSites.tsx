import Link from 'next/link';
import Image from 'next/image';
import { Globe } from 'lucide-react';
import { projects } from '@/config/projects';
import { InvitationFeature } from './DigitalInvitations';

function Screen({ file, alt, detail = false }: { file: string; alt: string; detail?: boolean }) {
  return <picture className={detail ? 'case-screen screen-detail' : 'case-screen screen-home'}>
    <source media="(max-width: 800px)" srcSet={'/' + file.replace('.webp', '-small.webp')} />
    <Image src={'/' + file} alt={alt} width={1150} height={720} />
  </picture>;
}

export function SelectedSites() {
  const selected = projects.filter(p => ['ss-builders', 'draughtsman-studio'].includes(p.slug)).slice(0, 2);

  return <section className="work-index" id="selected-work" aria-labelledby="work-index-title">
    <div className="wrap">
      <div className="work-index-heading">
        <h2 id="work-index-title">Selected <em>work.</em></h2>
        <Link href="/work" className="index-link">All projects</Link>
      </div>
      <div className="work-spreads">{selected.map(p =>
        <article className={'work-entry entry-' + p.slug} key={p.slug}>
          <Link href={'/work/' + p.slug} className="case-plate" aria-label={'View the ' + p.name + ' case study'}>
            <Screen file={p.gallery!} alt="" detail />
            <Screen file={p.media!} alt={p.name + ' website with its project gallery in the background.'} />
          </Link>
          <div className="case-copy">
            <span className="case-medium">{p.discipline}</span>
            <h3><Link href={'/work/' + p.slug}>{p.name}</Link></h3>
            <p>{p.description}</p>
            <div className="case-links">
              <Link href={'/work/' + p.slug} className="index-link">View case study</Link>
              {p.url && <a href={p.url} target="_blank" rel="noreferrer" aria-label={'Visit ' + p.name + ' website'}><Globe size={15} /> Live site</a>}
            </div>
          </div>
        </article>)}</div>
      <InvitationFeature />
    </div>
  </section>;
}
