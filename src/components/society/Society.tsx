import { getMedia } from '@/lib/catalog';
import { SocietyEdition } from './SocietyEdition';

export function Society() {
  const seal = getMedia({role:'society-logo',limit:1})[0]?.roundel;
  return <SocietyEdition seal={seal?.['64']} roundel={seal?.['512']}/>;
}
