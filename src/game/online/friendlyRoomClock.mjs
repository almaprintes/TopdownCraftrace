const two=n=>String(n).padStart(2,'0');
export function formatFriendlyRoomAge(ms){
 const seconds=Math.max(0,Math.floor(ms/1000));
 const minutes=Math.floor(seconds/60),hours=Math.floor(minutes/60);
 return (hours?two(hours)+':':'')+two(minutes%60)+':'+two(seconds%60);
}

// Both pilots receive the same server origin and a fresh server clock sample.
// Advance locally on a monotonic clock, even when the displayed wall time is wrong.
export function makeFriendlyRoomClock(now=()=>performance.now()){
 let anchor=null,shownMs=0,newest=0;
 function elapsed(){
   if(!anchor)return null;
   shownMs=Math.max(shownMs,anchor.age+Math.max(0,now()-anchor.local));
   return shownMs;
 }
 return {
   update(snapshot){
     const opened=snapshot?.room_opened_at_ms,serverNow=snapshot?.server_now_ms;
     if(!Number.isSafeInteger(opened)||opened<1||!Number.isSafeInteger(serverNow)||serverNow<opened||serverNow<newest)return false;
     newest=serverNow;
     anchor={age:Math.max(elapsed()??0,serverNow-opened),local:now()};
     return true;
   },
   elapsed
 };
}
