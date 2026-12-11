import extension from './recalviControlGeometry.json' with {type:'json'};
import {buildTrackRibbon} from '../tracks/TrackBuilder.js';

export const recalviControls=Object.freeze({
  ...extension,
  control:Object.freeze(extension.control),stop:Object.freeze(extension.stop)
});

// These are neutral sectors. The existing timed track and its width profile,
// culling, gate distances and stage revisions must stay byte-for-byte unchanged.
export function recalviControlTrack(track){
  const {control,runout}=recalviControls;
  return {...track,worldW:Math.max(track.worldW,runout.at(-1)[0]+650),
    start:{x:control.x,y:control.y,r:Math.atan2(control.ny,control.nx)}};
}
export function attachRecalviSectorRibbons(geom,track){
  const width=124;
  const build=list=>buildTrackRibbon({centerline:list.map(([x,y])=>({x,y,width})),
    trackWidth:width,grassMargin:track.grassMargin,sampleStepPx:track.sampleStepPx,cellSize:geom.cellSize,closed:false});
  const approach=build(recalviControls.approach),runout=build(recalviControls.runout);
  for(const sector of [approach,runout]){
    for(const [grid,extra] of [[geom.cells,sector.cells],[geom.grass.cells,sector.grass.cells]]){
      for(const [key,cell] of extra){
        const current=grid.get(key);
        if(current)current.polys.push(...cell.polys);else grid.set(key,cell);
      }
    }
  }
  for(const key of ['center','left','right']){
    geom[key]=[...approach[key].slice(0,-1),...geom[key],...runout[key].slice(1)];
  }
  for(const key of ['left','right']){
    if(geom.originalEdges)geom.originalEdges[key]=[...approach[key].slice(0,-1),...geom.originalEdges[key],...runout[key].slice(1)];
    geom.grass[key]=[...approach.grass[key].slice(0,-1),...geom.grass[key],...runout.grass[key].slice(1)];
  }
  return geom;
}
