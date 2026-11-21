'use client';
import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';
export function SiteWorld({children}: {children:ReactNode}) {
  const section=usePathname()?.split('/')[1];
  return <div className="pm-world" data-world={section==='arena'||section==='society'?section:'studio'}>{children}</div>;
}
