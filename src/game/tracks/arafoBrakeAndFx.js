import { ARAFO_RALLY_TRACK_ID } from './rallyDrivingProfile.js';

export function useArafoBrakePilot(trackKey, prod, search='') {
  return !prod && trackKey===ARAFO_RALLY_TRACK_ID &&
    new URLSearchParams(search).get('arafoBrake')!=='legacy';
}

// Brake pressure builds from a light touch to strong braking. Representative
// deceleration is ~33 px/s² at first contact, ~350 px/s² by a firm hold for
// the Spark, including the inherited per-car mass and installed parts.
export function arafoBrakeDeceleration(brakeForce, heldSeconds, massFactor=1) {
  const t=Math.max(0,Math.min(1,(Number(heldSeconds)||0)/.48));
  const pressure=.16+.84*t*t*(3-2*t);
  return Math.max(0,brakeForce) * massFactor * (.16+.14*t) * pressure;
}

export function brakeArafoForwardSpeed(speed, force, held, dt, massFactor) {
  return Math.max(0,speed-arafoBrakeDeceleration(force,held,massFactor)*dt);
}

export function arafoVisualStage(scene) {
  return scene?.trackKey===ARAFO_RALLY_TRACK_ID && scene?.track?.closed===false;
}

export function arafoWheelMarkLayout(sprite, rig) {
  const width=Number(sprite?.displayWidth), length=Number(sprite?.displayHeight);
  if(!rig || !(width>0 && length>=width))return null;
  const along=Number(rig.rotation||0), c=Math.cos(along), s=Math.sin(along);
  const localX=Number(sprite.x||0),localY=Number(sprite.y||0);
  const turn=along+Number(sprite.rotation||0), tc=Math.cos(turn),ts=Math.sin(turn);
  const x=rig.x+localX*c-localY*s,y=rig.y+localX*s+localY*c;
  // The same sprite coordinate system used for light calibration: y+ is
  // rearward and x+ runs across the axle. Transform through skin and rig.
  const rear=length*.27, half=width*.32;
  return {leftX:x-tc*half-ts*rear,leftY:y-ts*half+tc*rear,
    rightX:x+tc*half-ts*rear,rightY:y+ts*half+tc*rear,
    scale:Math.max(.15,Math.min(1,width/32))};
}
