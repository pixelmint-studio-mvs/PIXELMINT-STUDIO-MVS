import { Fragment } from 'react';
import Image from 'next/image';

const names = /\b(Adobe Illustrator|Adobe Photoshop|Adobe|Photoshop|Illustrator|Canva|Figma|Affinity|Procreate|Blender|Antigravity|Google Meet)\b/gi;
export function AppNames({text}:{text:string}){
  return <>{text.split(names).map((word,index)=>index%2
    ? <span key={index} className="app-name"><Image src={'/brand/apps/'+word.toLowerCase().replace(/^adobe /,'').replace(/ /g,'-')+'.svg'} alt="" width={20} height={20}/>{word}</span>
    : <Fragment key={index}>{word}</Fragment>)}</>;
}
