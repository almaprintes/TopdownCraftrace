// Display exactly the solid footprints derived from the roadbook, not a
// separate decorative estimate. Chevrons/ends remain legible on phone screens.
export function paintIsoraTemporaryBarrier(scene,zone){
  if(zone?.appearance!=='rally-chicane'||zone.points?.length!==4)return null;
  const [a,b,c,d]=zone.points;
  if(![a,b,c,d].every(p=>Number.isFinite(p?.x)&&Number.isFinite(p?.y)))return null;
  const g=scene.add.graphics().setDepth(-17);
  g.fillStyle(0x28272d,1);
  g.fillPoints([a,b,c,d],true);
  const mid=(p,q,t)=>({x:p.x+(q.x-p.x)*t,y:p.y+(q.y-p.y)*t});
  const count=Math.max(3,Math.round(Math.hypot(b.x-a.x,b.y-a.y)/15));
  for(let i=0;i<count;i++){
    const start=i/count,end=(i+1)/count;
    g.fillStyle(i%2===0?0xe55035:0xfff0cc,1);
    g.fillPoints([mid(a,b,start),mid(a,b,end),mid(d,c,end),mid(d,c,start)],true);
  }
  g.lineStyle(2.5,0x443335,1);
  g.strokePoints([a,b,c,d],true);
  scene.uiCam?.ignore?.(g);
  return g;
}
