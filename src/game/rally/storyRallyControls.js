import {isoraGateDistance} from '../tracks/rallyDrivingProfile.js';

// Outside the timed gates, use only the road already present on this route.
// These controls are in-game placements, not surveyed road-book positions.
export function storyRallyControls(track,distanceM) {
  const points=track?.centerline;
  if(!Array.isArray(points)||points.length<2||!(distanceM>0))return null;
  const cum=[0];
  for(let i=1;i<points.length;i++){
    const a=points[i-1],b=points[i];
    cum.push(cum.at(-1)+Math.hypot(b.x-a.x,b.y-a.y));
  }
  const from=isoraGateDistance(points,cum,track.startLine),to=isoraGateDistance(points,cum,track.finishLine);
  if(!Number.isFinite(from)||!Number.isFinite(to)||!(to>from))return null;
  const metresPerPx=distanceM/(to-from),total=cum.at(-1);
  const controlAt=Math.max(60,from-70/metresPerPx);
  const stopAt=Math.min(total-95,to+90/metresPerPx);
  if(!(from-controlAt>75&&stopAt-to>100))return null;
  const sample=d=>{
    let i=1;
    while(i+1<cum.length&&cum[i]<d)i++;
    const a=points[i-1],b=points[i],len=cum[i]-cum[i-1],u=(d-cum[i-1])/len;
    return {x:a.x+(b.x-a.x)*u,y:a.y+(b.y-a.y)*u};
  };
  const marker=d=>{
    const a=sample(d-20),b=sample(d+20),n=Math.hypot(b.x-a.x,b.y-a.y);
    return {...sample(d),nx:(b.x-a.x)/n,ny:(b.y-a.y)/n,width:track.trackWidth};
  };
  const path=(a,b)=>[{...sample(a),d:a},...points.flatMap((p,i)=>cum[i]>a&&cum[i]<b?[{x:p.x,y:p.y,d:cum[i]}]:[]),{...sample(b),d:b}];
  return {control:marker(controlAt),stop:marker(stopAt),warning:marker(Math.max(from+30,to-25/metresPerPx)),
    approachMeters:Math.round((from-controlAt)*metresPerPx),stopMeters:Math.round((stopAt-to)*metresPerPx),
    approachPath:path(controlAt,from),stopPath:path(to,stopAt),metresPerPx,from,stopAt};
}

// Link distance follows the road, not the chord between landmarks.
export function storyRallyRemaining(path,x,y,end,scale){
  let nearest=Infinity,station=path[0].d;
  for(let i=1;i<path.length;i++){
    const a=path[i-1],b=path[i],dx=b.x-a.x,dy=b.y-a.y,ll=dx*dx+dy*dy;
    if(!ll)continue;
    const u=Math.max(0,Math.min(1,((x-a.x)*dx+(y-a.y)*dy)/ll));
    const dist=(x-a.x-dx*u)**2+(y-a.y-dy*u)**2;
    if(dist<nearest){nearest=dist;station=a.d+(b.d-a.d)*u;}
  }
  return Math.max(0,Math.round((end-station)*scale));
}
