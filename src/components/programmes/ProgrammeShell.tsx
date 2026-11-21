import Link from 'next/link';
import type { ReactNode } from 'react';
import Image from 'next/image';
import { getMedia } from '@/lib/catalog';
import '../media/media.css';
import './programmes.css';

export function ProgrammeShell({path,children}:{path:string;children:ReactNode}) {
  const arena=path.split('/')[0]==='arena';
  const root=arena?'/arena':'/society';
  const roundel=arena?undefined:getMedia({role:'society-logo',limit:1})[0]?.roundel?.['64'];
  const links=arena?[['Overview','/'],['Challenges','/#challenges'],['Rules','/rules/'],['Gallery','/gallery/'],['Register','/register/'],['Submit','/submit/']]:[['Overview','/'],['Courses','/#courses'],['Register','/register/'],['Exam','/exam/'],['Status','/status/'],['Portal','/portal/login/'],['Verify','/verify/']];
  return <div className={'programme-shell '+(arena?'arena-world':'society-world')+(path==='society/exam'?' exam-world':'')}>
    <nav className="programme-nav" aria-label={(arena?'Arena':'Society')+' navigation'}><div className="programme-wrap">
      <Link className="programme-wordmark" href={root+'/'}>{roundel && <Image src={roundel} alt="" width={28} height={28}/>} {arena?'Creative Arena':'PixelMint Society'}</Link>
      <div className="programme-navlinks">{links.map(([label,href])=><Link key={label} href={root+href} aria-current={root+href==='/'+path+'/'?'page':undefined}>{label}</Link>)}</div>
    </div></nav>
    {children}
  </div>;
}

