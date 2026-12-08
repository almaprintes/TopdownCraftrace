import {mountIsoraPhotoTiles} from './isoraPhotoTiles.js';

export function mountIsoraBackdrop(scene,track){
  scene._isoraBackdropActive=true;
  scene._isoraBackdropReady=false;
  const cam=scene.cameras.main;
  cam.setBackgroundColor('#414538');
  const chunks=[];
  const offset=Number(track?.meta?.photoWorldOffset)||0;
  const source=scene.track.geom;
  const n=source.center.length;

  // Small per-chunk ribbons; no world-size canvas or geometry mask.
  function polygon(g,outer,inner,from,to,fill,alpha){
    g.fillStyle(fill,alpha);
    g.beginPath();
    g.moveTo(...outer[from]);
    for(let i=from+1;i<=to;i++)g.lineTo(...outer[i]);
    for(let i=to;i>=from;i--)g.lineTo(...inner[i]);
    g.closePath();
    g.fillPath();
  }
  function line(g,points,from,to,width,color,alpha){
    g.lineStyle(width,color,alpha);
    g.beginPath();
    g.moveTo(...points[from]);
    for(let i=from+1;i<=to;i++)g.lineTo(...points[i]);
    g.strokePath();
  }
  for(let a=0;a<n-1;a+=52){
    const b=Math.min(n-1,a+52);
    let x1=Infinity,y1=Infinity,x2=-Infinity,y2=-Infinity;
    for(let i=a;i<=b;i++){
      const {x,y}=source.center[i];
      x1=Math.min(x,x1);y1=Math.min(y,y1);x2=Math.max(x,x2);y2=Math.max(y,y2);
    }
    const g=scene.add.graphics().setDepth(-20).setVisible(false);
    const editing=!!scene._isoraStudioTrack;
    polygon(g,source.left,source.right,a,b,0x35373a,editing ? .88:.48);
    line(g,source.left,a,b,2.4,0xc6bcac,editing ? .92:.56);
    line(g,source.right,a,b,2.4,0xc6bcac,editing ? .92:.56);
    scene.uiCam?.ignore(g);
    chunks.push({g,x1:x1-120,y1:y1-120,x2:x2+120,y2:y2+120});
  }

  const position=()=>scene.car||track.start;
  const frame=()=>{
    const p=position(),zoom=Math.max(.56,cam.zoom||1);
    return {x:p.x,y:p.y,halfW:(cam.width||932)/zoom/2,halfH:(cam.height||430)/zoom/2};
  };
  mountIsoraPhotoTiles(scene,{offset,view:frame,ignoreCamera:scene.uiCam,
    onReady:(ix,iy,size)=>{
      const p=position();
      if(Math.floor((p.x-offset)/size)===ix&&Math.floor((p.y-offset)/size)===iy)scene._isoraBackdropReady=true;
    }
  });
  let last=-Infinity;
  function step(now){
    if(now-last<90)return;
    last=now;
    const {x,y,halfW,halfH}=frame();
    const radiusX=Math.max(625,halfW+460),radiusY=Math.max(460,halfH+430);
    for(const c of chunks)c.g.setVisible(c.x2>=x-radiusX&&c.x1<=x+radiusX&&c.y2>=y-radiusY&&c.y1<=y+radiusY);
  }
  scene.events.on('postupdate',step);
  scene.events.once('shutdown',()=>{
    scene._isoraBackdropActive=false;
    scene._isoraBackdropReady=false;
    scene.events.off('postupdate',step);
    for(const c of chunks)c.g.destroy();
  });
  step(0);
}
