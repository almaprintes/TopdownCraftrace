// The spectator camera follows a plain point, never a physics body. The
// backdrop reads the same point during postupdate, before Phaser preRender.
export function createRallyBroadcastCamera(scene){
 const cam=scene?.cameras?.main;
 const focus={x:0,y:0};
 let previous=null;
 function follow(x,y,angle){
  if(!cam||!Number.isFinite(x)||!Number.isFinite(y))return false;
  if(!previous){
   previous={target:cam._follow,lerpX:cam.lerp?.x??1,lerpY:cam.lerp?.y??1,
    offsetX:cam.followOffset?.x??0,offsetY:cam.followOffset?.y??0,
    deadzone:cam.deadzone&&{width:cam.deadzone.width,height:cam.deadzone.height},
    roundPixels:cam.roundPixels,scrollX:cam.scrollX,scrollY:cam.scrollY};
  }
  // Start without waiting for a distant previous target to ease away.
  // Position changes remain continuous for the analytical pilot path.
  const advance=Number.isFinite(angle)?42:0;
  focus.rotation=angle;
  focus.x=x+(advance?Math.cos(angle)*advance:0);
  focus.y=y+(advance?Math.sin(angle)*advance:0);
  scene._rallyBroadcastFocus=focus;
  if(cam._follow!==focus){
   cam.setDeadzone();
   cam.startFollow(focus,false,1,1,0,0);
  }
  cam.centerOn(focus.x,focus.y);
  return true;
 }
 function restore(){
  if(!previous)return;
  if(scene._rallyBroadcastFocus===focus)scene._rallyBroadcastFocus=null;
  const old=previous;
  previous=null;
  cam.stopFollow();
  if(old.deadzone)cam.setDeadzone(old.deadzone.width,old.deadzone.height);
  else cam.setDeadzone();
  if(old.target){
   // startFollow reapplies the camera's prior driver, smoothing and offset.
   cam.startFollow(old.target,old.roundPixels,old.lerpX,old.lerpY,old.offsetX,old.offsetY);
  }else{
   cam.roundPixels=old.roundPixels;
   cam.setScroll(old.scrollX,old.scrollY);
  }
 }
 scene?.events?.once?.('shutdown',restore);
 return {follow,restore};
}
