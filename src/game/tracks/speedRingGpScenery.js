import {RING,paintSpeedRingArt,speedRingOutline} from './speedRingScenery.js';

export const SPEED_RING_GP_ID='speed-ring-gp';
export const GP=Object.freeze({...RING,w:340});
const K=.552284749831;

export function speedRingGpOutline(spacing=78){
  const {x0,x1,cy,r}=GP,top=cy-r,bottom=cy+r,pts=[{x:x0,y:bottom}];
  const lerp=(a,b,t)=>a+(b-a)*t;
  function straight(x,y){
    const from=pts.at(-1),n=Math.max(1,Math.ceil(Math.hypot(x-from.x,y-from.y)/spacing));
    for(let i=1;i<=n;i++)pts.push({x:lerp(from.x,x,i/n),y:lerp(from.y,y,i/n)});
  }
  function bezier(x1,y1,x2,y2,x3,y3){
    const a=pts.at(-1);
    const d=Math.hypot(x1-a.x,y1-a.y)+Math.hypot(x2-x1,y2-y1)+Math.hypot(x3-x2,y3-y2);
    const n=Math.max(4,Math.ceil(d/spacing));
    for(let i=1;i<=n;i++){
      const t=i/n,u=1-t;
      pts.push({x:u**3*a.x+3*u*u*t*x1+3*u*t*t*x2+t**3*x3,y:u**3*a.y+3*u*u*t*y1+3*u*t*t*y2+t**3*y3});
    }
  }
  const kr=K*r;
  straight(x1,bottom);
  bezier(x1+kr,bottom,x1+r,cy+kr,x1+r,cy);
  bezier(x1+r,cy-kr,x1+kr,top,x1,top);
  straight(4480,top);
  // Drop from the speedway into a late-apex right/left rhythm section.
  bezier(4275,top,4120,1045,4120,1255);
  straight(4120,1435);
  bezier(4120,1685,3970,1820,3720,1820);
  straight(3340,1820);
  bezier(3090,1820,3040,2070,2795,2070);
  bezier(2535,2070,2300,1860,2300,1580);
  straight(2300,1275);
  bezier(2300,1045,2130,top,x0,top);
  bezier(x0-kr,top,x0-r,cy-kr,x0-r,cy);
  bezier(x0-r,cy+kr,x0-kr,bottom,x0,bottom);
  pts.pop();
  return pts;
}

export const gpClosure=()=>[{x:3330,y:660},{x:3330,y:1110}];

export function gpKerbs(points=speedRingGpOutline(61)){
  const result=[];
  // Decor-only kerb strokes; racing width and road queries come from the ribbon.
  for(let i=0;i<points.length;i++){
    const a=points[(i+points.length-1)%points.length],b=points[i],c=points[(i+1)%points.length];
    if(b.x<2130||b.x>4480||b.y<1110||b.y>2175)continue;
    const h0=Math.atan2(b.y-a.y,b.x-a.x),h1=Math.atan2(c.y-b.y,c.x-b.x);
    const bend=Math.atan2(Math.sin(h1-h0),Math.cos(h1-h0));
    if(Math.abs(bend)<.12)continue;
    const h=Math.atan2(c.y-a.y,c.x-a.x),d=Math.hypot(c.x-b.x,c.y-b.y);
    const o=Math.sign(bend)*(GP.w/2+17), x=b.x-Math.sin(h)*o,y=b.y+Math.cos(h)*o;
    result.push({points:[{x:x-Math.cos(h)*d*.38,y:y-Math.sin(h)*d*.38},
      {x:x+Math.cos(h)*d*.38,y:y+Math.sin(h)*d*.38}],color:i%2?'#e7e1d3':'#d24d42'});
  }
  return result;
}

export function paintSpeedRingGpArt({rect,line,dot}){
  paintSpeedRingArt({rect,line,dot});
  // Reset the north paddock to make room for the GP lane. The original front
  // straight, stands, garages south of the route and outer wall stay familiar.
  rect(1960,1120,3060,1140,'#2d4340');
  for(let i=0;i<6;i++)rect(1960,1130+i*185,3060,92,i%2?'#334d45':'#304842');
  // Closed old back-straight bypass: visibly blocked where the concrete lives.
  line(gpClosure(),31,'#151c23');
  line(gpClosure(),16,'#e1cf9f');
  for(let i=0;i<9;i++)rect(3311,670+i*48,38,12,i%2?'#d75a47':'#ece9da');
  for(let i=0;i<5;i++){
    const x=2630+i*210,y=1138+(i%2)*18;
    rect(x+10,y+16,169,152,'#202a2e');
    rect(x,y,169,137,'#697c83');
    rect(x,y,169,20,'#a4b9bf');
    rect(x+14,y+110,141,12,'#44717b');
  }
  rect(2880,2395,1060,380,'#273b3e');
  rect(2908,2417,1004,327,'#43515b');
  for(let i=0;i<10;i++){
    const x=2940+i*96;
    rect(x,2427,3,121,'#798488');rect(x,2593,3,110,'#798488');
    if(i%3!==0){
      const y=i%2?2474:2620;
      rect(x+34,y,44,74,i%2?'#bb614b':'#9aada9');
      rect(x+40,y+16,30,18,'#4e6770');
    }
  }
  const trace=speedRingGpOutline(52).filter(p=>p.x>=1950&&p.x<=4481&&p.y>=GP.cy-GP.r&&p.y<2190);
  if(trace.length)line(trace,GP.w+78,'#182a2d',false);
  for(const kerb of gpKerbs()){
    line(kerb.points,29,'#253537',false);line(kerb.points,20,kerb.color,false);
  }
  rect(4300,2310,500,165,'#263039');
  rect(4316,2325,462,125,'#8f7670');rect(4316,2325,462,16,'#c7a69d');
  for(let i=0;i<8;i++)rect(4332+i*55,2362,37,44,i%2?'#d99458':'#6a8086');
}

export function mountSpeedRingGpScenery(scene){
  const g=scene.add.graphics().setDepth(-85);
  const c=hex=>Number.parseInt(hex.slice(1),16);
  paintSpeedRingGpArt({
    rect:(x,y,w,h,hex)=>g.fillStyle(c(hex)).fillRect(x,y,w,h),
    dot:(x,y,r,hex)=>g.fillStyle(c(hex)).fillCircle(x,y,r),
    line:(pts,w,hex,closed)=>g.lineStyle(w,c(hex),1).strokePoints(pts,closed,closed)
  });
  const title=scene.add.text(3300,1435,'SPEED RING GP',{
    fontFamily:'system-ui, sans-serif',fontSize:'74px',fontStyle:'bold italic',color:'#f4d0a6'
  }).setOrigin(.5).setDepth(-84);
  scene.uiCam?.ignore?.(g);scene.uiCam?.ignore?.(title);
  return g;
}

export function gpOuterWall(){return speedRingOutline(GP.r+RING.w/2+61);}
