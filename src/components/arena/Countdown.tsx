'use client';
import { useEffect, useState } from 'react';
export function Countdown({date}:{date:string}) {
  const [minutes,setMinutes]=useState<number|null>(null);
  useEffect(()=>{
    const tick=()=>setMinutes(Math.max(0,Math.ceil((Date.parse(date)-Date.now())/60000)));
    tick();const timer=setInterval(tick,30000);return ()=>clearInterval(timer);
  },[date]);
  return minutes===null?null:<time dateTime={date}>{minutes===0?'Entry period ended':Math.floor(minutes/1440)+'d '+Math.floor(minutes%1440/60)+'h '+minutes%60+'m until entries close'}</time>;
}
