'use client';
import {useState,type FormEvent} from 'react';
import {AnniversaryOrders} from './AnniversaryOrders';
import {apiRequest} from '../lib/api';
import {useConsoleSession} from './ConsoleSessionProvider';

type EventCopy={title?:string;description?:string;image?:string;link?:string;visible?:boolean};
const copySlots:Record<string,string> = {
  home_community:'Home / Community', home_services:'Home / Services', home_process:'Home / Process',
  home_team:'Home / Team',home_trail:'Home / Pixel trail',home_why:'Home / How we work',
  ...Object.fromEntries(['work','about','services','contact'].flatMap(page=>['title','intro'].map(slot=>[page+'_'+slot,page+' / '+slot])))
};
export function StudioPublishing({images,initial,settings}:{images:string[];initial:string|undefined;settings:{key:string;value_json:string}[]}){
  const {getToken}=useConsoleSession();
  const [event,setEvent]=useState<EventCopy>(()=>initial?JSON.parse(initial):{});
  const [slot,setSlot]=useState('home_team');
  const [values,setValues]=useState<Record<string,string>>(()=>Object.fromEntries(settings.filter(row=>row.key.startsWith('copy_')).map(row=>[row.key.slice(5), JSON.parse(row.value_json)])));
  const [result,setResult]=useState('');const [busy,setBusy]=useState(false);
  async function submit(e:FormEvent<HTMLFormElement>,action:'image'|'event'|'copy'){
    e.preventDefault();const form=new FormData(e.currentTarget);
    const submitter=(e.nativeEvent as SubmitEvent).submitter as HTMLButtonElement|null;
    setBusy(true);setResult('');
    try{
      if(action==='image'){
        if(!images.includes(String(form.get('source'))))throw Error('Choose an existing image path.');
        if(submitter?.value==='restore')await apiRequest('/console/cms/image/restore',getToken,{method:'POST',body:JSON.stringify({source:form.get('source')})});
        else await apiRequest('/console/cms/image',getToken,{method:'POST',body:form});
        setResult('Website image updated. Reload the public page to see it.');
      }else if(action==='copy'){
        await apiRequest('/console/cms/settings/copy_'+slot,getToken,{method:'PUT',body:JSON.stringify({value:values[slot]?.trim()??''})});
        setResult('Page text saved. Reload the public page to see it.');
      }else if(action==='event'){
        if(event.visible&&!event.title?.trim())throw Error('Give the event a title before publishing.');
        if(event.link && !/^\/(?!\/)[a-zA-Z0-9/_#?=&-]*$/.test(event.link))throw Error('Use a path on the studio website.');
        if(event.image && !images.includes(event.image))throw Error('Choose an available studio image.');
        await apiRequest('/console/cms/settings/seasonal_event',getToken,{method:'PUT',body:JSON.stringify({value:event})});setResult('Homepage event saved.');

      }
    }catch(error){setResult(error instanceof Error?error.message:'Could not save.')}finally{setBusy(false)}
  }
  return <section className="pm-card studio-publishing"><h2>Website publishing</h2>
    <datalist id="studio-image-paths">{images.map(src=><option key={src} value={src}/>)}</datalist>
    <form onSubmit={e=>submit(e,'copy')}><h3>Page text</h3>
      <label>Section<select value={slot} onChange={e=>setSlot(e.target.value)}>{Object.entries(copySlots).map(([key,label])=><option key={key} value={key}>{label}</option>)}</select></label>
      <label>Published wording<textarea maxLength={400} value={values[slot]??''} placeholder="Leave blank to use the original studio wording" onChange={e=>setValues({...values,[slot]:e.target.value})}/></label>
      <button disabled={busy}>Save wording</button>
    </form>
    <form onSubmit={e=>submit(e,'image')}><h3>Replace a public website image</h3>
      <label>Original image path<input name="source" list="studio-image-paths" placeholder="/brand/anniversary-one.webp" required/></label>
      <label>New artwork · JPEG, PNG or WebP, up to 3 MB<input name="image" type="file" accept="image/jpeg,image/png,image/webp" required/></label>
      <label>Image description<input name="alt" maxLength={220} required/></label>
      <button disabled={busy}>Publish replacement</button> <button value="restore" formNoValidate disabled={busy}>Restore original</button>
    </form>
    <form onSubmit={e=>submit(e,'event')}><h3>Seasonal homepage event</h3>
      <label>Event title<input value={event.title??''} maxLength={100} onChange={e=>setEvent({...event,title:e.target.value})}/></label>
      <label>Offer details<textarea value={event.description??''} maxLength={600} onChange={e=>setEvent({...event,description:e.target.value})}/></label>
      <label>Artwork path<input list="studio-image-paths" value={event.image??''} onChange={e=>setEvent({...event,image:e.target.value})}/></label>
      <label>Website destination<input value={event.link??''} placeholder="/contact/" onChange={e=>setEvent({...event,link:e.target.value})}/></label>
      <label><input type="checkbox" checked={!!event.visible} onChange={e=>setEvent({...event,visible:e.target.checked})}/> Show on homepage</label>
      <button disabled={busy}>Save event</button>
    </form>
    <AnniversaryOrders/>
    <p role="status">{result}</p></section>
}
