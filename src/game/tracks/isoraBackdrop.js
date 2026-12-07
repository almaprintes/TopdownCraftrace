import photos from './library/rally-isora-aripe-chio/photos.json';

const assetRoot=import.meta.env.BASE_URL+'assets/tracks/rally-isora-aripe-chio/';
let sequence=0;

export function mountIsoraBackdrop(scene,track){
  scene._isoraBackdropActive=true;
  scene._isoraBackdropReady=false;
  const cam=scene.cameras.main;
  cam.setBackgroundColor('#414538');
  const id=++sequence, tiles=new Map(), chunks=[];
  const offset=Number(track?.meta?.photoWorldOffset)||0;
  let live=true,last=-Infinity,lastLook=null;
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
    polygon(g,source.left,source.right,a,b,0x35373a,.96);
    line(g,source.left,a,b,2.4,0xc6bcac,.92);
    line(g,source.right,a,b,2.4,0xc6bcac,.92);
    scene.uiCam?.ignore(g);
    chunks.push({g,x1:x1-120,y1:y1-120,x2:x2+120,y2:y2+120});
  }

  function dispose(t){
    t.aborted=true;
    if(t.image){t.image.onload=null;t.image.onerror=null;t.image.src='';}
    t.sprite?.destroy();
    if(scene.textures.exists(t.key))scene.textures.remove(t.key);
  }
  function load(ix,iy,path){
    const key=`isora-${id}-${ix}-${iy}`;
    const t={key,image:new Image(),sprite:null,aborted:false};
    t.image.onload=()=>{
      if(!live||t.aborted)return;
      if(!scene.textures.exists(key))scene.textures.addImage(key,t.image);
      scene.textures.get(key).setFilter(0); // LINEAR: aerial tiles, not pixel art.
      t.sprite=scene.add.image(ix*photos.size+offset-.30,iy*photos.size+offset-.30,key)
        .setOrigin(0,0).setDisplaySize(photos.size+.60,photos.size+.60).setDepth(-100);
      scene.uiCam?.ignore(t.sprite);
      const p=scene.car||track.start;
      if(Math.floor((p.x-offset)/photos.size)===ix&&Math.floor((p.y-offset)/photos.size)===iy)scene._isoraBackdropReady=true;
      t.image=null;
    };
    t.image.onerror=()=>{t.image=null;t.failedAt=performance.now();};
    t.image.src=assetRoot+path;
    return t;
  }
  function step(now){
    if(!live||now-last<90)return;
    last=now;
    const car=scene.car||track.start;
    const p={x:Number(car.x),y:Number(car.y)};
    if(!Number.isFinite(p.x)||!Number.isFinite(p.y))return;
    if(lastLook&&Math.abs(lastLook.x-p.x)<3&&Math.abs(lastLook.y-p.y)<3&&tiles.size>0&&![...tiles.values()].some(t=>t.failedAt))return;
    lastLook=p;
    const zoom=Math.max(.60,cam.zoom||1);
    const radiusX=Math.max(625,(cam.width||932)/zoom/2+460);
    const radiusY=Math.max(460,(cam.height||430)/zoom/2+430);
    for(const c of chunks)c.g.setVisible(c.x2>=p.x-radiusX&&c.x1<=p.x+radiusX&&c.y2>=p.y-radiusY&&c.y1<=p.y+radiusY);
    const distance=(x,y)=>(x-p.x)**2+(y-p.y)**2;
    const wanted=photos.tiles.map(row=>{
      const x=row[0]*photos.size+offset,y=row[1]*photos.size+offset;
      return {row,dist:distance(Math.max(x,Math.min(p.x,x+photos.size)),Math.max(y,Math.min(p.y,y+photos.size)))};
    }).filter(e=>e.dist<=2000**2).sort((a,b)=>a.dist-b.dist).slice(0,6);
    const goal=new Set(wanted.map(e=>e.row[2]));
    for(const [key,t] of tiles){
      if(!goal.has(key)||(t.failedAt&&performance.now()-t.failedAt>2500)){
        dispose(t);tiles.delete(key);
      }
    }
    for(const {row:[ix,iy,path]} of wanted)if(!tiles.has(path))tiles.set(path,load(ix,iy,path));
  }
  scene.events.on('postupdate',step);
  scene.events.once('shutdown',()=>{
    live=false;
    scene._isoraBackdropActive=false;
    scene._isoraBackdropReady=false;
    scene.events.off('postupdate',step);
    for(const c of chunks)c.g.destroy();
    for(const t of tiles.values())dispose(t);
    tiles.clear();
  });
  step(0);
}
