import {isPhotoRallyStage} from '../tracks/rallyDrivingProfile.js';
import {mountIsoraPhotoTiles} from '../tracks/isoraPhotoTiles.js';

export function isIsoraReferenceMeta(meta){
  return isPhotoRallyStage(meta?.trackId);
}

// Preserve the bends instead of keeping every third point irrespective of
// curvature. Fractions below are stage world units, not screen pixels.
export function simplifyIsoraEditorPoints(points,{maxNodes=320,tolerance=15}={}){
  if(points.length<=maxNodes)return points;
  const simplify=e=>{
    const kept=new Set([0,points.length-1]);
    const stack=[[0,points.length-1]];
    while(stack.length){
      const [i,j]=stack.pop(),a=points[i],b=points[j];
      const dx=b.x-a.x,dy=b.y-a.y,len=dx*dx+dy*dy;
      let far=e*e,pick=-1;
      for(let k=i+1;k<j;k++){
        const p=points[k],t=len?Math.max(0,Math.min(1,((p.x-a.x)*dx+(p.y-a.y)*dy)/len)):0;
        const d=(p.x-a.x-t*dx)**2+(p.y-a.y-t*dy)**2;
        if(d>far){far=d;pick=k;}
      }
      if(pick>=0){kept.add(pick);stack.push([i,pick],[pick,j]);}
    }
    return [...kept].sort((a,b)=>a-b).map(i=>points[i]);
  };
  let edited=simplify(tolerance);
  while(edited.length>maxNodes){tolerance*=1.25;edited=simplify(tolerance);}
  return edited;
}

export function syncIsoraStudioReference(scene){
  const meta=scene._importedTrackMeta?.meta;
  const active=isIsoraReferenceMeta(meta)&&!scene._imageCanvas;
  if(!active){
    if(scene._stopIsoraStudioReference){
      scene._stopIsoraStudioReference();
      scene._editZoomMin=.12;
    }
    return false;
  }
  if(scene._stopIsoraStudioReference&&scene._isoraStudioReferenceId===meta.trackId)return true;
  scene._stopIsoraStudioReference?.();
  const cam=scene._editCam;
  if(!cam)return false;
  const offset=Number(meta.photoWorldOffset)||0;
  scene._editZoomMin=.005; // whole-stage view uses vector geometry only
  const stop=mountIsoraPhotoTiles(scene,{trackId:meta.trackId,offset,depth:3,ignoreCamera:scene.cameras.main,view:()=>{
    if(!scene._guideVisible||cam.zoom<.18)return null;
    return {x:cam.scrollX+cam.width/2,y:cam.scrollY+cam.height/2,
      halfW:cam.width/(2*cam.zoom),halfH:cam.height/(2*cam.zoom)};
  }});
  function cleanup(){
    stop();
    scene.events.off('shutdown',cleanup);
    scene._stopIsoraStudioReference=null;
    scene._isoraStudioReferenceId=null;
  }
  scene._isoraStudioReferenceId=meta.trackId;
  scene._stopIsoraStudioReference=cleanup;
  scene.events.once('shutdown',cleanup);
  return true;
}
