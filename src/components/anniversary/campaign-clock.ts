export const announcement=Date.parse('2026-11-29T00:00:00+05:30');
export const opening=Date.parse('2026-12-05T00:00:00+05:30');
export const closing=Date.parse('2026-12-06T00:00:00+05:30');

export type CampaignPhase = 'loading'|'before'|'open'|'closed';
export function getAnniversaryClock(now:number|null):{phase:CampaignPhase;units:number[]}{
  const phase=now===null?'loading':now<opening?'before':now<closing?'open':'closed';
  const target=phase==='open'?closing:opening;
  const seconds=now===null?0:Math.max(0,Math.ceil((target-now)/1000));
  return {phase,units:[Math.floor(seconds/86400),Math.floor(seconds/3600)%24,Math.floor(seconds/60)%60,seconds%60]};
}

export function announcementProgress(now:number|null){
  return now===null ? 0 : Math.max(0,Math.min(1,(now-announcement)/(opening-announcement)));
}
