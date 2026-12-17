const clamp=(x,a,b)=>Math.max(a,Math.min(x,b));
export function rallyTrafficPhase(procedure,timing,now){
 if(procedure){
  if(procedure.phase==='stop'||procedure.phase==='done')
   return Math.max(0,(procedure.stageRecord?.timedMs??procedure.rawMs??procedure.elapsed??0)+(procedure.neutralClock?.getElapsed()??0));
  if(procedure.phase==='countdown')return -(procedure.countdown?.getRemaining()??0);
  if(procedure.phase!=='run')return null;
 }
 return timing?.started&&Number.isFinite(timing.lapStart)?Math.max(0,now-timing.lapStart):null;
}

// No rubber-banding: the simulated entrant's local clock follows the same
// green-to-finish timeline that produced its split sheet and official time.
export function rallyTrafficPose(motion,driverElapsed,index,carWidth,fallbackWidth,out){
 const {path,clock,finish,face}=motion;
 if(!Number.isFinite(driverElapsed)||driverElapsed<0||driverElapsed>=finish)return false;
 const last=clock.length-1;
 let lo=0,hi=last;
 while(lo+1<hi){
  const mid=(lo+hi)>>1;if(clock[mid]<=driverElapsed)lo=mid;else hi=mid;
 }
 const f=clamp((driverElapsed-clock[lo])/Math.max(.1,clock[hi]-clock[lo]),0,1);
 const x=path.x[lo]+(path.x[hi]-path.x[lo])*f,y=path.y[lo]+(path.y[hi]-path.y[lo])*f;
 const a=Math.max(0,lo-1),b=Math.min(last,hi+1);
 const dx=path.x[b]-path.x[a],dy=path.y[b]-path.y[a],len=Math.hypot(dx,dy);
 const width=path.width[lo]||fallbackWidth,room=Math.max(0,width*.5-carWidth*.65);
 const fade=Math.min(1,(lo+f)/3,(last-lo-f)/3);
 const offset=clamp(room*(index%2===0?.37:-.37)+
    Math.sin((lo+f)*.085+index)*(7-face)*Math.min(room*.045,1.9),-room*.66,room*.66)*fade;
 out.x=x-(len?dy/len:0)*offset;out.y=y+(len?dx/len:0)*offset;
 out.angle=Math.atan2(dy,dx);
 out.speed=1000*Math.hypot(path.x[hi]-path.x[lo],path.y[hi]-path.y[lo])/Math.max(.1,clock[hi]-clock[lo]);
 return true;
}
