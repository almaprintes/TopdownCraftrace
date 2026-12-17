import { reducedDraftDrag } from '../ai/speedRingDraft.js';
import { brakeArafoForwardSpeed, arafoBrakeLongitudinalDragScale } from '../tracks/arafoBrakeAndFx.js';
import { getRallyDrivingProfile, nextRallyThrottleHeld, applyRallyDriveProfile } from '../tracks/rallyDrivingProfile.js';

function clamp(n, a, b) { return Math.max(a, Math.min(b, n)); }
function wrapPi(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

/**
 * Advance the existing player motor, brakes and steering. No world stepping
 * or coordinate conversion; caller supplies its pre-integration axes/speed.
 * Invoke with .call(vehicle, ...); each car owns its mutable driving state.
 * Do not change or recompute engine inputs before/after this call in RaceScene.
 */
export function stepPlayerDrivetrain(body, dt, up, down, left, right, t, dirX, dirY, speed) {
// Derived from the saved driver when this Campaign race was entered.
const pilot=this._storyRaceContext?.handling;
let accel = this.accel ?? 0;
let brakeForce = this.brakeForce ?? 0;
const longitudinalResponse = clamp(Number(this.carParams?.longitudinalResponse ?? 1), 0.05, 1);
const linearDrag = (this.linearDrag ?? 0) * (down ? 1 : longitudinalResponse);
const engineBrake = this.engineBrake ?? 0;
accel *= longitudinalResponse;

let maxFwd = this.maxFwd ?? 1; // let (lo vamos a poder penalizar por terreno)
let maxRev = this.maxRev ?? 1;

let turnRate = this.turnRate ?? 0;
const turnMin = this.turnMin ?? 0.1;

// Reusable RALLY profile for open stages; only the PWA solo session uses the matched Arafo tune.
// Per-car specs and upgrades stay untouched; only this frame is transformed.
const rallyProfile = getRallyDrivingProfile(this.trackKey, this.track?.meta, this._arafoBrakePilot);
const worldScale = rallyProfile?.worldScale ?? 1;
this._rallyThrottleHeldSeconds = nextRallyThrottleHeld(
  rallyProfile, this._rallyThrottleHeldSeconds, up && !down, dt
);
const rallyDrive = applyRallyDriveProfile(
  rallyProfile, {accel,maxFwd,maxRev,brakeForce}, this._rallyThrottleHeldSeconds
);
accel=rallyDrive.accel;
maxFwd=rallyDrive.maxFwd;
maxRev=rallyDrive.maxRev;
brakeForce=rallyDrive.brakeForce;

// =========================
// SURFACE PHYSICS
// =========================

// Raven Hollow: reduced bite on the actual road, not a grass/off-road penalty.
const looseDirt = this._looseDirtDriving === true && this._surface === 'TRACK';
if (looseDirt) {
  accel *= 0.94;
  brakeForce *= 0.78;
}

// Césped: penalización MEDIA (recuperable)
if (this._surface === 'GRASS') {
  // 1) motor “ahogado” pero menos
  accel *= 0.65;

  // 2) menos capacidad de giro pero menos
  turnRate *= 0.80;
// penalizamos velocidad maxima en ambos sentidos
  maxFwd *= 0.90;
maxRev *= 0.90;
  // 3) drag medio y estable por tiempo (independiente de FPS)
  //    En ~1s te deja aprox al 55% de velocidad
  const extra = Math.pow(0.55, dt);
  body.velocity.x *= extra;
  body.velocity.y *= extra;
}

// Off-road: penalización DURA (TU BLOQUE original, intacto)
if (this._surface === 'OFF') {
  // 1) motor “ahogado”
  accel *= 0.35;

  // 2) menos capacidad de giro
  turnRate *= 0.60;
// penalizamos velocidad maxima en ambos sentidos
 maxFwd *= 0.75;
maxRev *= 0.75; 
  // 3) drag extra fuerte y estable por tiempo (independiente de FPS)
  //    En ~1s te deja aprox al 18% de velocidad (muy penalizante)
  const extra = Math.pow(0.18, dt);
  body.velocity.x *= extra;
  body.velocity.y *= extra;
}
// Freno motor "global" (coeficiente para suavizar, NO pisa engineBrake del coche)
const engineBrakeCoef = 0.04; // ajustable
// Aceleración / freno (con curva para que cueste llegar a punta)
{
  // velocidad longitudinal (signada)
  const fwdSpeedNow = body.velocity.x * dirX + body.velocity.y * dirY;
  const absFwdNow = Math.abs(fwdSpeedNow);

  // 0..1 respecto a maxFwd (usa maxFwd, no maxSpeed, para que el feeling sea consistente)
  const v01 = clamp(absFwdNow / Math.max(1, maxFwd), 0, 1);

  // Curva de empuje: al principio empuja mucho, al final casi nada
  // (sube el 1.8 si quieres aún MÁS difícil llegar a punta)
  const accelCurve = 1 - Math.pow(v01, 1.8);

  // Empuje efectivo
  const accelEff = accel * accelCurve;

  if (up && !down) {
    body.velocity.x += dirX * accelEff * dt;
    body.velocity.y += dirY * accelEff * dt;
  }

  const arafoForwardBrake=down&&this._arafoBrakePilot&&this.track?.closed===false&&
    (fwdSpeedNow>0.5*worldScale||this._brakeCycleForwardLock);
  if (down) {
    // Scale positive braking only, never the reverse pedal or engine.
    const serviceBrake=pilot&&(fwdSpeedNow>0||arafoForwardBrake)?brakeForce*pilot.frenada:brakeForce;
    if(arafoForwardBrake){
      const fwd=Math.max(0,fwdSpeedNow);
      const next=brakeArafoForwardSpeed(fwd,serviceBrake,this._brakeHoldSec,dt,this._massBrakeFactor?.()||1,worldScale);
      const change=next-fwdSpeedNow;
      body.velocity.x+=dirX*change;
      body.velocity.y+=dirY*change;
      this._arafoForwardBrakeThisFrame=true;
    }else{
      body.velocity.x -= dirX * serviceBrake * dt;
      body.velocity.y -= dirY * serviceBrake * dt;
    }
    // RALLY rotates through existing chassis and tyres, not a fake brake yaw.
    // Preserve the old behaviour in unrelated non-rally open stages.
    if (!rallyProfile && (this.track?.meta?.closed === false || this.track?.meta?.raceType === 'stage') &&
        Math.abs(t.stickX || 0) > 0.12 && speed > 20) {
      this.car.rotation += Math.sign(t.stickX) * 2.4 * dt;
    }
  }

// Freno motor (solo cuando NO hay gas NI freno)
if (!up && !down && engineBrake > 0) {
  const fwd = body.velocity.x * dirX + body.velocity.y * dirY;

  if (Math.abs(fwd) > 0.0001) {
    // ⚠️ multiplicamos por 0.35 para suavizar
    const dec = engineBrake * 0.05 * dt * worldScale;

    const newAbs = Math.max(0, Math.abs(fwd) - dec);
    const newFwd = Math.sign(fwd) * newAbs;

    const dv = newFwd - fwd;
    body.velocity.x += dirX * dv;
    body.velocity.y += dirY * dv;
  }
}
  // Drag base (exponencial = estable y suave)
  // Nota: linearDrag sigue mandando, pero ahora se aplica “bien”
  const exponent=linearDrag*dt*60;
  const drag = Math.exp(-exponent);
  body.velocity.x *= drag;
  body.velocity.y *= drag;
  if(up&&!down&&this._surface==='TRACK'&&!this._openStageFinished&&!this._survivalFinished&&!this._survivalPlayerOut){
    const drafting=this._offlineFourBridge?.drafting??this._crafRaceLiveBridge?.drafting??
      this._rallyRoadTraffic?.drafting??this._survivalDraft;
    reducedDraftDrag(body,dirX,dirY,exponent,drafting?.playerStrength);
  }
  if(arafoForwardBrake&&this._surface==='TRACK'){
    // Retain lateral drag but avoid stacking full longitudinal drag on top
    // of the light pedal. This is before collisions, not a velocity restore.
    const forward=body.velocity.x*dirX+body.velocity.y*dirY;
    const restore=forward*Math.expm1(linearDrag*dt*(60-arafoBrakeLongitudinalDragScale(this._brakeHoldSec)));
    body.velocity.x+=dirX*restore;
    body.velocity.y+=dirY*restore;
  }
}
    // Límite de velocidad por sentido
    const fwdSpeed = body.velocity.x * dirX + body.velocity.y * dirY;
    const newSpeed = Math.sqrt(
      body.velocity.x * body.velocity.x +
      body.velocity.y * body.velocity.y
    );
    const maxSpeed = fwdSpeed >= 0 ? maxFwd : maxRev;

    if (newSpeed > maxSpeed) {
      const s = maxSpeed / newSpeed;
      body.velocity.x *= s;
      body.velocity.y *= s;
    }

// ===============================
// STEERING (por perfil en carParams)
// ===============================

// Perfil de dirección (si por lo que sea no existe, usa fallback ARCADE)
const BASE_STEERING = {
  profile: 'BASE',
  yawSpeedMin: 12,
  steerSat: 0.45,
  lowSpeedSteer: 0.35,
  highSpeedLimit: 0.75,
  lateralGrip: 6
};

const S = (this.carParams && this.carParams.steering) ? this.carParams.steering : BASE_STEERING;

// Velocidad longitudinal (solo avance real)
const forwardSpeed =
  body.velocity.x * dirX +
  body.velocity.y * dirY;

const absFwdSpeed = Math.abs(forwardSpeed);
const yawSpeedMin = S.yawSpeedMin * worldScale;
const speed01 = clamp(absFwdSpeed / maxFwd, 0, 1);

// Rampa hasta “régimen”
const steerT = clamp(speed01 / S.steerSat, 0, 1);
const baseSteer =
  S.lowSpeedSteer + (1 - S.lowSpeedSteer) * steerT;

// Limitación a alta velocidad (estabilidad)
const highSpeedSteer =
  1 - (1 - S.highSpeedLimit) * speed01;

let turnFactor = baseSteer * highSpeedSteer;

// En casi parado: el coche NO rota (ruedas pueden girar, pero no hay yaw real)
if (absFwdSpeed < yawSpeedMin) {
  turnFactor *= absFwdSpeed / yawSpeedMin;
}

if (rallyProfile) turnFactor *= rallyProfile.steering;
else if (this.track?.meta?.closed === false || this.track?.meta?.raceType === 'stage') turnFactor *= 1.55;
const maxTurn = turnRate * turnFactor * (pilot?.trazada ?? 1); // rad/s

// --------------------------------
// 1) Teclado: volante clásico
// --------------------------------
if (left && !right) this.car.rotation -= maxTurn * dt;
if (right && !left) this.car.rotation += maxTurn * dt;

// --------------------------------
// 2) Táctil: stick (solo si hay avance)
// --------------------------------
const stickMag = Math.sqrt(
  t.stickX * t.stickX + t.stickY * t.stickY
);

if (
  !left &&
  !right &&
  stickMag > 0.15 &&
  absFwdSpeed > yawSpeedMin
) {
  const target = Math.atan2(t.stickY, t.stickX);
  const diff = wrapPi(target - this.car.rotation);

  const EPS = 0.02;
  if (Math.abs(diff) > EPS) {
    const step = clamp(diff, -maxTurn * dt, maxTurn * dt);
    this.car.rotation += step;
  } else {
    this.car.rotation = target;
  }
}

// =======================================
// FRONT-STEER FEEL: reduce slip lateral
// =======================================
const steeringInput =
  (left && !right) ||
  (right && !left) ||
  (stickMag > 0.15);

if (steeringInput || looseDirt) {
  const vx0 = body.velocity.x;
  const vy0 = body.velocity.y;

  // Ejes del coche
  const fx = Math.cos(this.car.rotation);
  const fy = Math.sin(this.car.rotation);
  const rx = -fy;
  const ry = fx;

  // vF = componente forward, vL = componente lateral
  const vF = vx0 * fx + vy0 * fy;
  const vL = vx0 * rx + vy0 * ry;

  const grip = (S.lateralGrip || 0) * (pilot?.regularidad ?? 1);
  // Gentle passive recovery keeps the car controllable after releasing the
  // wheel; under steering, retain most lateral velocity for a sustained slide.
  const k = looseDirt ? -Math.expm1(-grip * (steeringInput ? 0.32 : 0.22) * dt)
    : clamp(grip * dt, 0, 1);
  const vL2 = vL * (1 - k);

  body.velocity.x = fx * vF + rx * vL2;
  body.velocity.y = fy * vF + ry * vL2;
}

}
