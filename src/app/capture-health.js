// Feed state is scoped to the open journal. Never persist broker responses.
let notice="";
const listeners=new Set();
export const captureNotice=()=>notice;
export const onCaptureChange=fn=>listeners.add(fn);
export function updateCapture({paused,waiting,error}){
  const next=paused?"Automatic import paused. Review your connection and reconcile missing or changed fills.":
    error?"Recorder needs attention. Check undelivered trades.":
    waiting>0?"Recorder has "+waiting+" waiting. Journal totals may be incomplete.":"";
  if(next===notice)return;
  notice=next;
  for(const fn of listeners)fn();
}
