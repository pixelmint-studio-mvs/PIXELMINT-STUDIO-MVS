import { randomInt } from 'node:crypto';

export function shuffled(values) {
  const result=[...values];
  for (let i=result.length-1;i>0;i--) {
    const j=randomInt(i+1);
    [result[i],result[j]]=[result[j],result[i]];
  }
  return result;
}
export async function challengePassed(token,origin) {
  const secret=process.env.TURNSTILE_SECRET_KEY;
  if (!secret) return !process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY && !token;
  if (typeof token!=='string'||!token||token.length>2048) return false;
  const response=await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify',{
    method:'POST',body:new URLSearchParams({secret,response:token}),signal:AbortSignal.timeout(8000)
  });
  if(!response.ok)return false;
  const result=await response.json();
  return result.success===true && result.hostname===new URL(origin).hostname;
}
export function availableBriefs(db,programme) {
  const used=new Set(db.prepare('SELECT brief FROM arena_assignment WHERE programme=?').all(programme.id).map(row=>row.brief));
  return programme.briefs.filter(b=>typeof b.id==='string' && b.id && typeof b.theme==='string' && b.theme && typeof b.prompt==='string' && b.prompt && !used.has(b.id));
}
export function reserveBrief(db,programme,member) {
  if (!Array.isArray(programme.briefs)) return null;
  const remaining=availableBriefs(db,programme);
  if(!remaining.length)throw Object.assign(new Error('All briefs for this challenge have been assigned.'),{status:409});
  const brief=remaining[randomInt(remaining.length)];
  db.prepare('INSERT INTO arena_assignment(member,programme,brief,theme,prompt) VALUES(?,?,?,?,?)').run(member,programme.id,brief.id,brief.theme,brief.prompt);
  return {theme:brief.theme,prompt:brief.prompt};
}
export async function emailBrief(db,member) {
  if(!process.env.RESEND_API_KEY || !process.env.ARENA_EMAIL_FROM) return false;
  const row=db.prepare('SELECT a.*,m.email FROM arena_assignment a JOIN member m ON m.id=a.member WHERE a.member=?').get(member);
  if(!row || row.emailed)return !!row?.emailed;
  try {
    const response=await fetch('https://api.resend.com/emails',{method:'POST',signal:AbortSignal.timeout(6500),
      headers:{Authorization:'Bearer '+process.env.RESEND_API_KEY,'Content-Type':'application/json','Idempotency-Key':'arena-brief-'+member},
      body:JSON.stringify({from:process.env.ARENA_EMAIL_FROM,to:[row.email],subject:'Your PixelMint Arena creative brief',text:row.theme+'\n\n'+row.prompt+'\n\nKeep your registration reference and private access key for submission.'})});
    if(!response.ok)return false;
    db.prepare('UPDATE arena_assignment SET emailed=1 WHERE member=?').run(member);
    return true;
  }catch{return false;}
}

