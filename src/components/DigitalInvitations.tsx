import Image from 'next/image';
import Link from 'next/link';
import { ArrowLeft, ArrowUpRight } from 'lucide-react';
import { invitations, invitationPath } from '@/config/invitations';
import './digital-invitations.css';

export function InvitationCovers() {
  return (
    <div className="invitation-covers" aria-hidden="true">
      {invitations.map(card => (
        <Image key={card.cover} src={'/invitations/' + card.cover + '-small.webp'} alt="" width={216} height={360} />
      ))}
    </div>
  );
}

export function InvitationFeature() {
  return (
    <Link href={invitationPath} className="invitation-feature">
      <InvitationCovers />
      <div>
        <h3>Digital invitations</h3>
        <p>Explore our coded Nikah and Walima cards.</p>
      </div>
      <ArrowUpRight size={28} aria-hidden="true" />
    </Link>
  );
}

export function DigitalInvitations() {
  return (
    <section className="invitation-edition">
      <div className="wrap">
        <Link href="/work/" className="invitation-back">
          <ArrowLeft size={16} /> All work
        </Link>
        <header className="invitation-heading">
          <h1>
            Digital <em>invitations.</em>
          </h1>
          <p>
            Two Nikah invitations and a Walima reception card, designed and coded by PixelMint Studio. Open a card to
            see its gates part.
          </p>
        </header>
        <div className="invitation-gallery">
          {invitations.map(card => (
            <article className={'invitation-item invite-' + card.cover} key={card.cover}>
              <a
                href={card.url}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={'Open ' + card.names + '’s ' + card.occasion + ' invitation in a new tab'}
                className="invitation-plate"
              >
                <Image
                  src={'/invitations/' + card.cover + '.webp'}
                  alt={card.alt}
                  width={card.cover === 'riyazur-walima' ? 607 : 720}
                  height={1080}
                />
              </a>
              <div className="invitation-caption">
                <span>{card.occasion}</span>
                <h2>{card.names}</h2>
                <p>{card.description}</p>
                <a
                  className="invitation-open"
                  href={card.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={'Open ' + card.names + '’s ' + card.occasion + ' invitation in a new tab'}
                >
                  Open invitation <ArrowUpRight size={17} />
                </a>
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
