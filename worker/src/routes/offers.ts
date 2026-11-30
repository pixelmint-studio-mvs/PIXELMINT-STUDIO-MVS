import { Hono } from 'hono';
import { requireAuth } from '../auth/firebase.js';
import { requireAdminPermission } from '../auth/rbac.js';
import { randomId } from '../lib/crypto.js';
import { parseJsonBody, requireString } from '../lib/http.js';
import { rateLimitMiddleware } from '../security/middleware.js';
import { HttpError, type HonoAppEnv } from '../types.js';
import { renderBenefitCard } from '../certificates/benefit-card.js';
import { enqueueAndDispatchEmail, resolveStudioReplyTo } from '../notifications/service.js';
import { buildStudioAdminNoticeEmail } from '../notifications/templates.js';

export const OPEN = Date.parse('2026-12-05T00:00:00+05:30');
export const CLOSE = Date.parse('2026-12-06T00:00:00+05:30');
export const EXPIRY = Date.parse('2027-12-06T00:00:00+05:30');
const categories:Record<string,string> = {
  website:'Website design and development', 'web-app':'Custom web application',
  'mobile-app':'Mobile application', 'major-digital':'Major digital development project'
};
type Order = {
  id:string; user_id:string; customer_name:string; service:string; brief:string; placed_at:string;
  confirmed_at:string|null; card_number:string|null; project_reference:string|null;
  revoked_at:string|null; redeemed_at:string|null;
};
function checkWindow(now:number) {
  if(now<OPEN || now>=CLOSE) throw new HttpError(409,'CAMPAIGN_CLOSED','Placement and confirmation are available only on 5 December 2026, India time.');
}
function cardDetails(order:Order) {
  return {cardNumber:order.card_number,category:categories[order.service],discountPercent:50,
    activatedAt:order.confirmed_at,validThrough:'2027-12-05',
    status:order.revoked_at?'revoked':Date.now()>=EXPIRY?'expired':order.redeemed_at?'redeemed':'valid'};
}
function ownerView(order:Order|null) {
  return order && {id:order.id,customerName:order.customer_name,service:order.service,brief:order.brief,
    placedAt:order.placed_at,projectReference:order.project_reference,card:order.card_number?cardDetails(order):null};
}
const missing=()=>new HttpError(404,'NOT_FOUND','No matching anniversary order was found.');
export const offers=new Hono<HonoAppEnv>();
offers.use('*',async(c,next)=>{c.header('Cache-Control','private, no-store');await next()});
offers.get('/clock',c=>c.json({now:Date.now()}));
offers.get('/verify',rateLimitMiddleware('anniversary-verify',40,60_000),async c=>{
  const ref=(c.req.query('ref')??'').trim().toUpperCase();
  if(!/^PM1-[0-9A-F]{32}$/.test(ref))return c.json({status:'invalid'});
  const row=await c.env.DB.prepare('SELECT * FROM anniversary_orders WHERE card_number=?').bind(ref).first<Order>();
  return c.json(row?cardDetails(row):{status:'invalid'});
});
offers.use('*',requireAuth({requireVerifiedEmail:true}));
offers.get('/mine',async c=>{
  const row=await c.env.DB.prepare('SELECT * FROM anniversary_orders WHERE user_id=?').bind(c.get('authUser')!.userId).first<Order>();
  return c.json({order:ownerView(row)});
});
offers.post('/orders',async c=>{
  const auth=c.get('authUser')!;
  const body=await parseJsonBody<Record<string,unknown>>(c);
  const service=requireString(body.service,'service',32);
  if(!Object.hasOwn(categories,service)||body.acceptedTerms!==true)throw new HttpError(400,'ELIGIBILITY','Select an eligible service and accept the campaign terms.');
  const name=requireString(body.customerName,'customerName',80);
  const brief=requireString(body.brief,'brief',1800);
  const now=Date.now();
  checkWindow(now);
  const db=c.env.DB;
  const ins=await db.prepare('INSERT INTO anniversary_orders(id,user_id,customer_name,service,brief,placed_at) VALUES(?,?,?,?,?,?) ON CONFLICT(user_id) DO NOTHING')
    .bind(randomId(),auth.userId,name,service,brief,new Date(now).toISOString()).run();
  const row=await db.prepare('SELECT * FROM anniversary_orders WHERE user_id=?').bind(auth.userId).first<Order>();
  if(!row || row.service!==service || row.brief!==brief || row.customer_name!==name)throw new HttpError(409,'ALREADY_PLACED','This account already has an anniversary order. Open your order details.');
  if((ins.meta?.changes ?? 0)>0){
    const replyTo=resolveStudioReplyTo(c.env);
    const serviceLabel=categories[row.service]??row.service;
    const adminTpl=buildStudioAdminNoticeEmail({
      consoleUrl:c.env.CONSOLE_URL,
      replyTo,
      programme:'studio',
      eventTitle:`New Anniversary Order (${serviceLabel})`,
      referenceLabel:'Order ID',
      referenceValue:row.id,
      summaryLine:`${row.customer_name} placed a First Anniversary campaign order (${serviceLabel}). Review inside Website CMS -> Anniversary order register.`,
      consolePath:'/cms/',
    });
    await enqueueAndDispatchEmail(c.env,db,{
      idempotencyKey:`studio:anniversary-order:${row.id}`,
      recipientEmail:replyTo,
      recipientType:'studio_admin',
      programme:'studio',
      templateName:'studio_admin_anniversary_order',
      subject:adminTpl.subject,
      htmlBody:adminTpl.htmlBody,
      textBody:adminTpl.textBody,
      metadata:{orderId:row.id,service:row.service},
    });
  }
  return c.json({order:ownerView(row)});
});
offers.get('/card',async c=>{
  const row=await c.env.DB.prepare('SELECT * FROM anniversary_orders WHERE user_id=? AND card_number IS NOT NULL').bind(c.get('authUser')!.userId).first<Order>();
  if(!row)throw missing();
  const url=new URL('/anniversary/verify/',c.env.PUBLIC_SITE_URL||'https://pixelmintstudiomvs.com');
  url.hash=row.card_number!;
  const svg=await renderBenefitCard(row.customer_name,cardDetails(row).category!,row.card_number!,cardDetails(row).status,url.href);
  return c.body(svg,200,{'Content-Type':'image/svg+xml; charset=utf-8','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'none'; style-src 'unsafe-inline'"});
});
const staff=requireAdminPermission('admin.manage');
offers.get('/orders',staff,async c=>{
  const after=c.req.query('after')||'';
  const rows=await c.env.DB.prepare('SELECT o.*,u.email FROM anniversary_orders o JOIN users u ON u.id=o.user_id WHERE o.id>? ORDER BY o.id LIMIT 51').bind(after).all<Order & {email:string}>();
  const page=rows.results.slice(0,50);
  return c.json({orders:page.map(row=>({...ownerView(row),email:row.email})),next:rows.results.length>50?page[49]!.id:null});
});
offers.post('/orders/:id/confirm',staff,async c=>{
  const db=c.env.DB;
  const id=c.req.param('id');
  const body=await parseJsonBody<Record<string,unknown>>(c);
  const project=requireString(body.projectReference,'projectReference',100);
  if(body.eligibilityReviewed!==true)throw new HttpError(400,'REVIEW','Confirm the agreed scope and eligible fee first.');
  const lookup=db.prepare('SELECT * FROM anniversary_orders WHERE id=?').bind(id);
  const before=await lookup.first<Order>();
  if(!before)throw missing();
  if(!before.confirmed_at){
    const now=Date.now();checkWindow(now);
    await db.prepare('UPDATE OR IGNORE anniversary_orders SET confirmed_at=?,confirmed_by=?,project_reference=?,card_number=? WHERE id=? AND confirmed_at IS NULL AND placed_at>=? AND placed_at<?')
      .bind(new Date(now).toISOString(),c.get('adminCtx')!.userId,project,'PM1-'+randomId().replace(/-/g,'').toUpperCase(),id,new Date(OPEN).toISOString(),new Date(CLOSE).toISOString()).run();
  }
  const confirmed=await lookup.first<Order>();
  if(!confirmed?.card_number || confirmed.project_reference?.toLowerCase()!==project.toLowerCase())throw new HttpError(409,'PROJECT_CONFLICT','This order or project reference could not be confirmed. Review the existing record.');
  return c.json({order:ownerView(confirmed)});
});
for(const action of ['redeem','revoke'] as const){
  offers.post('/orders/:id/'+action,staff,async c=>{
    const now=Date.now();
    const statement=action==='redeem'
      ? 'UPDATE anniversary_orders SET redeemed_at=?,redeemed_by=? WHERE id=? AND confirmed_at IS NOT NULL AND revoked_at IS NULL AND redeemed_at IS NULL AND ? < ?'
      : 'UPDATE anniversary_orders SET revoked_at=?,revoked_by=? WHERE id=? AND confirmed_at IS NOT NULL AND revoked_at IS NULL';
    const args:(number|string)[]=[new Date(now).toISOString(),c.get('adminCtx')!.userId,requireString(c.req.param('id'),'order',64)];
    if(action==='redeem')args.push(now,EXPIRY);
    const result=await c.env.DB.prepare(statement).bind(...args).run();
    if(!result.meta.changes)throw new HttpError(409,'UNAVAILABLE','This action is unavailable for the current card status.');
    return c.json({ok:true});
  });
}
