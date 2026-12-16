export const VOLCANO_TRI_OVAL_ID='volcano-tri-oval';
export const VOLCANO_TRI_OVAL=Object.freeze({
 worldW:8300,worldH:5040,width:400,finishX:4230,finishY:980,wallGap:64
});

// Counter-clockwise stock-car tri-oval. The long backstretch is dead straight;
// the stadium side has a shallow, rounded dogleg rather than a third 90° turn.
const corners=[
 [830,980,1100],[830,3260,1100],[4100,4130,1530],
 [7460,3270,1100],[7460,980,1100],
];
const mix=(p,q,t)=>({x:p.x+(q.x-p.x)*t,y:p.y+(q.y-p.y)*t});
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const rounded=corners.map(([x,y,cut],i)=>{
 const asPoint=([x,y])=>({x,y});
 const at={x,y},p=asPoint(corners.at(i-1)),n=asPoint(corners[(i+1)%corners.length]);
 return {at,from:mix(at,p,cut/dist(at,p)),to:mix(at,n,cut/dist(at,n))};
});
export function volcanoTriOvalLine(offset=0,spacing=70){
 const out=[];
 for(let i=0;i<rounded.length;i++){
  const {from,to,at}=rounded[i],end=rounded[(i+1)%rounded.length].from;
  let count=Math.ceil((dist(from,at)+dist(at,to))/spacing);
  for(let j=0;j<count;j++){
   const t=j/count;out.push(mix(mix(from,at,t),mix(at,to,t),t));
  }
  count=Math.ceil(dist(to,end)/spacing);
  for(let j=0;j<count;j++)out.push(mix(to,end,j/count));
 }
 if(!offset)return out;
 return out.map((p,i)=>{
  const a=out.at(i-1),b=out[(i+1)%out.length],d=dist(a,b);
  return {x:p.x-(b.y-a.y)*offset/d,y:p.y+(b.x-a.x)*offset/d};
 });
}
export function paintVolcanoTriOval({rect,line,dot}){
 const {worldW,worldH,width,wallGap}=VOLCANO_TRI_OVAL;
 const contour=(offset,w,c)=>line(volcanoTriOvalLine(offset),w,c,true);
 rect(0,0,worldW,worldH,'#24232a');
 // Irregular lava-flow strata, compact asphalt apron and buff-topped retaining wall.
 line([{x:0,y:110},{x:1070,y:404},{x:2330,y:300},{x:3810,y:520},{x:5870,y:270},{x:8300,y:430}],405,'#49302e');
 line([{x:0,y:4700},{x:1880,y:4600},{x:4140,y:4800},{x:6330,y:4470},{x:8300,y:4710}],540,'#4e332e');
 for(let i=0;i<53;i++){
  const x=180+(i*617)%7930,y=i%2?215+(i*47)%305:4530+(i*47)%280;
  dot(x,y,12+(i*7)%29,i%3?'#5c3c33':'#926247');
 }
 rect(1700,1740,4850,1270,'#2d3536');
 for(let i=0;i<6;i++)rect(1840,1840+i*177,4540,62,'#364345');
 contour(0,790,'#1c2026');
 contour(0,680,'#53505a');
 contour(width/2+wallGap,44,'#29222a');
 contour(width/2+wallGap,14,'#e1aa86');
 contour(-width/2-24,55,'#625965');
 contour(-width/2-10,9,'#f2a953');
 // Box roofs, pit parking stripes and three continuous stands along the dogleg.
 for(let i=0;i<9;i++){
  const x=1940+i*497,y=1340;
  rect(x+18,y+28,418,182,'#20272d');rect(x,y,418,182,'#9b9091');
  rect(x,y,418,22,'#d7c3ae');rect(x,y+156,418,18,'#8e4e3b');
  rect(x+184,y+45,48,83,'#66616a');
 }
 for(let i=0;i<6;i++){
  const x=1680+i*915,y=3980+Math.round(590*(1-Math.abs(x-3650)/3550));
  rect(x+9,y+20,680,187,'#1b191e');rect(x,y,680,177,'#5e535e');
  rect(x,y,680,17,'#e3a675');rect(x,y+156,680,21,'#361c1d');
  for(let row=0;row<4;row++)for(let col=0;col<14;col++){
   const seed=(i*17+row*13+col*11)%23;
   rect(x+16+col*46,y+25+row*31,36,13,seed<11?'#a8674b':seed<16?'#d99263':seed<20?'#dfb488':'#b8b2ad');
  }
 }
 rect(2350,2795,3500,262,'#45404a');
 for(let i=0;i<28;i++){
  const x=2400+i*121;
  rect(x,2830,3,179,'#706574');
  if(i%4!==0)rect(x+29,2860+(i%2)*77,46,74,i%3===0?'#c86c4d':'#9da6ac');
 }
 for(let i=0;i<23;i++){
  const x=1540+i*231;dot(x,640,8,'#ead2b7');
 }
}
export function mountVolcanoTriOvalScenery(scene){
 const g=scene.add.graphics().setDepth(-85);
 const rgb=hex=>Number.parseInt(hex.slice(1),16);
 paintVolcanoTriOval({
  rect:(x,y,w,h,c)=>g.fillStyle(rgb(c)).fillRect(x,y,w,h),
  dot:(x,y,r,c)=>g.fillStyle(rgb(c)).fillCircle(x,y,r),
  line:(pts,w,c,closed)=>g.lineStyle(w,rgb(c),1).strokePoints(pts,closed,closed)
 });
 scene.uiCam?.ignore?.(g);
 const board=scene.add.text(4110,2300,'VOLCANO TRI-OVAL',{
  fontFamily:'system-ui, sans-serif',fontSize:'110px',fontStyle:'bold italic',
  color:'#f1ba97',letterSpacing:10
 }).setOrigin(.5).setDepth(-84);
 scene.uiCam?.ignore?.(board);
 return g;
}
