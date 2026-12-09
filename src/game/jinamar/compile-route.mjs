/** Compile surveyed metre-space paths into strict duel timing gates.
 * The physics adapter is still responsible for on-route continuity and deck collisions.
 */
const xy=([x,y])=>({x,y});
const sides=['A','B'];
export function compileJinamarRoutes(guide){
  const terminals=Object.fromEntries(guide.gates.map(g=>[g.id,g]));
  const paths=guide.legs;
  const lane=(a,b)=>a+'-to-'+b;
  function terminal(id,name,traversal,toTraversal=null){
    const t=terminals[id];
    return {id:name,a:xy(t.a),b:xy(t.b),normal:xy(t.normal),atTerminal:id,traversal,toTraversal};
  }
  function checkpoint(id,seg,i){
    const line=paths[seg].centerline, p=line[i], h=line[i-1], j=line[i+1];
    const dx=j.x-h.x, dy=j.y-h.y, l=Math.hypot(dx,dy), w=p.width/2;
    if(!l) throw new RangeError('Degenerate gate tangent '+id);
    return {id,a:{x:p.x-dy/l*w,y:p.y+dx/l*w},b:{x:p.x+dy/l*w,y:p.y-dx/l*w},
      normal:{x:dx/l,y:dy/l},s:p.s,traversal:seg};
  }
  function checks(traversal,prefix){
    const l=paths[traversal];
    const stations=[...Array.from({length:Math.floor((l.distanceM-30)/35)},(_,i)=>(i+1)*35),
      l.bridgeStationM-14,l.bridgeStationM+14]
      .sort((a,b)=>a-b).filter((x,i,arr)=>!i||x-arr[i-1]>3);
    return stations.map((x,n)=>checkpoint(prefix+n,traversal,l.centerline.findIndex(p=>p.s>=x)));
  }
  return sides.map((from,i)=>{
    const to=sides[1-i], firstLaneId=lane(from,to), returnLaneId=lane(to,from);
    const start=terminals[from];
    // Both spawns sit on apron belonging to the respective lane seam;
    // validate that before attaching the runtime chassis.
    const spawn={x:start.x-2.5*start.normal[0],y:start.y-2.5*start.normal[1],traversal:firstLaneId,onRoute:true};
    return {id:'jinamar-'+from,from,to,firstLaneId,returnLaneId,spawn,
      gates:[terminal(from,'start',firstLaneId),...checks(firstLaneId,'out-'),
        terminal(to,'split',firstLaneId,returnLaneId),...checks(returnLaneId,'back-'),
        terminal(from,'finish',returnLaneId)]};
  });
}
