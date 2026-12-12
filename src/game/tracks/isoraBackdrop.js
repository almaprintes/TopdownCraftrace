import {mountIsoraPhotoTiles} from './isoraPhotoTiles.js';
import {paintIsoraAsphaltChunks} from './isoraAsphalt.js';

export function mountIsoraBackdrop(scene,track){
  scene._isoraBackdropActive=true;
  scene._isoraBackdropReady=false;
  const cam=scene.cameras.main;
  cam.setBackgroundColor('#414538');
  const offset=Number(track?.meta?.photoWorldOffset)||0;
  const chunks=paintIsoraAsphaltChunks(scene,scene.track.geom,track);

  const position=()=>scene._rallyBroadcastFocus||scene.car||track.start;
  const frame=()=>{
    const p=position(),zoom=Math.max(.56,cam.zoom||1);
    return {x:p.x,y:p.y,halfW:(cam.width||932)/zoom/2,halfH:(cam.height||430)/zoom/2};
  };
  mountIsoraPhotoTiles(scene,{trackId:scene.trackKey,offset,view:frame,ignoreCamera:scene.uiCam,style:'rally',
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
    for(const c of chunks){
      const visible=c.x2>=x-radiusX&&c.x1<=x+radiusX&&c.y2>=y-radiusY&&c.y1<=y+radiusY;
      if(c.g.visible!==visible)c.g.setVisible(visible);
    }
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
