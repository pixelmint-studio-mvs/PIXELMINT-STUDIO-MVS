'use client';
import {useCallback,useEffect,useState,type FormEvent} from 'react';
import {apiRequest} from '../lib/api';
import {useConsoleSession} from './ConsoleSessionProvider';

type Order={id:string;customerName:string;email:string;brief:string;service:string;placedAt:string;projectReference:string|null;card:{cardNumber:string;status:string}|null};
type Page={orders:Order[];next:string|null};
export function AnniversaryOrders(){
  const {getToken,hasPermission}=useConsoleSession();
  const permitted=hasPermission('admin.manage');
  const [page,setPage]=useState<Page|null>(null),[cursor,setCursor]=useState(''),[refresh,setRefresh]=useState(0);
  const [notice,setNotice]=useState(''),[busy,setBusy]=useState(false);
  const load=useCallback(()=>apiRequest<Page>('/offers/orders?after='+encodeURIComponent(cursor),getToken),[getToken,cursor]);
  useEffect(()=>{
    if(!permitted)return;
    let active=true;
    void load().then(data=>{if(active)setPage(data)}).catch(()=>{if(active)setNotice('Could not load anniversary orders. Refresh to retry.')});
    return ()=>{active=false};
  },[permitted,refresh,load]);
  if(!permitted)return null;
  async function act(e:FormEvent<HTMLFormElement>,id:string,action:'confirm'|'redeem'|'revoke'){
    e.preventDefault();const fields=new FormData(e.currentTarget);setBusy(true);setNotice('');
    try{
      await apiRequest('/offers/orders/'+encodeURIComponent(id)+'/'+action,getToken,{method:'POST',body:JSON.stringify({
        projectReference:fields.get('project'),eligibilityReviewed:fields.has('reviewed')
      })});setRefresh(n=>n+1);setNotice(action==='confirm'?'Order confirmed. The customer can view and download the card.':action==='redeem'?'Benefit marked as used.':'Card revoked.');
    }catch(e){setNotice(e instanceof Error?e.message:'Update failed.')}finally{setBusy(false)}
  }
  return <section className="pm-card"><h3>Anniversary order register</h3><p>Confirm the agreed development fee and project reference with the customer on 5 December 2026 IST. Confirmation issues one card.</p>
    <button type="button" onClick={()=>{setNotice('');setRefresh(n=>n+1)}}>Refresh orders</button>
    {!page?<p>Loading order register…</p>:!page.orders.length?<p>No anniversary orders on this page.</p>:page.orders.map(order=><article key={order.id}>
    <h4>{order.customerName} · {order.service}</h4><p>{order.email} · Placed {new Date(order.placedAt).toLocaleString('en-IN',{timeZone:'Asia/Kolkata'})} IST</p><p>{order.brief}</p>
    {order.card?<><p>{order.projectReference} · {order.card.cardNumber} · {order.card.status}</p>
      {(['redeem','revoke'] as const).filter(a=>a==='redeem'?order.card?.status==='valid':order.card?.status!=='revoked').map(a=><details key={a}><summary>{a==='redeem'?'Mark benefit used':'Revoke card'}</summary><form onSubmit={e=>void act(e,order.id,a)}><label><input type="checkbox" required/> {a==='redeem'?'The agreed discount was applied to this confirmed project.':'I confirm this card must be revoked.'}</label><button disabled={busy}>Confirm {a==='redeem'?'redemption':'revocation'}</button></form></details>)}</>:
      <form onSubmit={e=>void act(e,order.id,'confirm')}><label>Agreed order or quote reference<input required maxLength={100} name="project"/></label>
      <label><input type="checkbox" required name="reviewed"/>I verified the customer, eligible major development scope and agreed service fee. The customer confirmed this order today.</label>
      <button disabled={busy}>Confirm order and issue card</button></form>}</article>)}
    {page?.next&&<button onClick={()=>{setPage(null);setCursor(page.next!)}}>Next orders</button>}
    {cursor&&<button onClick={()=>{setPage(null);setCursor('')}}>First page</button>}<p role="status">{notice}</p></section>;
}
