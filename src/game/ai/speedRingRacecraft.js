import {metersToPx,kmhToPxps} from '../cars/speedUnits.js';

const m=metersToPx;
const OVERLAP=m(2.4),LANE=m(3.35),MIN_CLEARANCE=m(4.5);
const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));
const dot=(x,y,fx,fy)=>x*fx+y*fy;

function relative(car,other){
  const dx=other.x-car.x,dy=other.y-car.y;
  return {ahead:dot(dx,dy,car.fx,car.fy),side:dot(dx,dy,-car.fy,car.fx),
    speed:dot(other.vx,other.vy,car.fx,car.fy),sideSpeed:dot(other.vx,other.vy,-car.fy,car.fx)};
}

export function speedRingTrafficPose(car,samples,index){
  if(!car||!samples?.length||!Number.isInteger(index))return car;
  const n=samples.length,a=samples[(index-4+n)%n],b=samples[(index+5)%n];
  const dx=b.x-a.x,dy=b.y-a.y,len=Math.hypot(dx,dy);
  if(len<1)return car;
  const fx=dx/len,fy=dy/len;
  return {...car,noseX:car.fx,noseY:car.fy,fx,fy,speed:Math.max(0,dot(car.vx,car.vy,fx,fy))};
}

export function speedRingPassStraight(samples,index,spacing,speed){
  if(!samples||samples.length<30||!Number.isInteger(index))return false;
  const n=samples.length,at=i=>samples[(index+i+n)%n];
  const reach=clamp(Math.round(speed*1.75/spacing),14,58);
  const a=at(-3),b=at(2),c=at(Math.round(reach*.52)),d=at(reach);
  const angle=(a,b)=>Math.atan2(b.y-a.y,b.x-a.x);
  const axis=angle(a,b),difference=v=>Math.abs(Math.atan2(Math.sin(v-axis),Math.cos(v-axis)));
  return difference(angle(b,c))<.10&&difference(angle(c,d))<.12;
}

function laneFree(car,laneShift,range,field,onTrack,states){
  const nx=-car.fy,ny=car.fx;
  for(const look of [0,range*.45,range]){
    for(const edge of [-m(.9),m(.9)]){
      const offset=laneShift+edge;
      if(!onTrack(car.x+car.fx*look+nx*offset,car.y+car.fy*look+ny*offset))return false;
    }
  }
  for(const other of field){
    if(other===car)continue;
    const rel=relative(car,other),reservation=states.get(other.key);
    const reserved=reservation?reservation.goal-reservation.offset:0;
    for(const future of [0,.45,.95]){
      const x=rel.ahead+(rel.speed-car.speed)*future;
      if(x<-m(5.5)||x>range+m(1))continue;
      const y=rel.side+clamp(rel.sideSpeed,-m(3),m(3))*future;
      if(Math.abs(y-laneShift)<OVERLAP||
        reservation?.phase==='pass'&&Math.abs(rel.side+reserved-laneShift)<OVERLAP)return false;
    }
  }
  return true;
}

function nearestAhead(car,field){
  let nearest=null;
  for(const other of field){
    if(other===car)continue;
    const rel=relative(car,other);
    if(rel.ahead<=0||rel.ahead>m(26)||Math.abs(rel.side)>OVERLAP||
      (nearest&&nearest.ahead<=rel.ahead))continue;
    nearest={...rel,key:other.key};
  }
  return nearest;
}

export function createSpeedRingRacecraft(){
  const states=new Map();
  return {
    command(car,field,{dt,now,onTrack,straight,wake,wakeLead}){
      let state=states.get(car.key);
      if(!state){
        state={phase:'follow',offset:0,goal:0,until:0,target:null,wakeTarget:null,wakeSeconds:0};
        states.set(car.key,state);
      }
      const front=nearestAhead(car,field);
      const drafting=!!front&&wake>.055&&(wakeLead==null||wakeLead===front.key);
      if(state.wakeTarget!==front?.key){
        state.wakeTarget=front?.key;state.wakeSeconds=0;
      }
      state.wakeSeconds=drafting?Math.min(1.3,state.wakeSeconds+dt):Math.max(0,state.wakeSeconds-dt*1.6);
      const merge=()=>laneFree(car,-state.offset,m(7),field,onTrack,states);
      if(state.phase==='pass'){
        const target=field.find(other=>other.key===state.target);
        const rel=target&&relative(car,target);
        const clear=!rel||rel.ahead<-MIN_CLEARANCE;
        const stalled=now>state.until&&(rel?.ahead??-Infinity)>m(3);
        if((clear||stalled)&&merge()){
          state.phase='return';state.goal=0;state.target=null;
        }else if(!straight&&merge()&&rel?.ahead>m(7)){
          // Never force a return alongside the car. A failed attempt can
          // fall back only after a real opening appears in the original line.
          state.phase='return';state.goal=0;state.target=null;
        }
      }
      if(state.phase==='return'&&Math.abs(state.offset)<1){
        state.phase='follow';state.until=now+.65;
      }
      const gain=front?car.speed-front.speed:0;
      // Only pull out after closing into a short passing window. Being in
      // the wake is not itself a reason to dodge: the follower needs a
      // sustained draft and positive closing speed before it commits.
      const window=clamp(m(8.4)+Math.max(0,gain-9)*.58,m(8.4),m(9.8));
      const cleanAirMargin=(car.cleanAirSpeed??0)-(front?.speed??0);
      const measuredRun=state.wakeSeconds>=.50&&gain>=7;
      // The safety headway can hold the pair at equal speed before the move.
      // Permit a late pass only if the chassis can actually pull clear in
      // clean air, not because a wake happened to be present a moment ago.
      const closeRun=state.wakeSeconds>=.85&&gain>=-3&&cleanAirMargin>=14&&front?.ahead<=m(7.6);
      const draftPass=drafting&&(measuredRun||closeRun);
      const openPass=!drafting&&gain>=19&&front?.ahead<=m(8);
      const obstruction=front&&front.speed<kmhToPxps(16)&&front.ahead<m(11.7);
      if(state.phase==='follow'&&now>=state.until&&front&&(obstruction||front.ahead<window)&&
         straight&&(obstruction||car.speed>kmhToPxps(28)&&(draftPass||openPass))){
        const sign=car.seat%2===0?1:-1;
        const range=Math.max(m(10),Math.min(m(20),front.ahead+m(4)));
        const side=[sign,-sign].find(s=>laneFree(car,s*LANE,range,field,onTrack,states));
        if(side){
          state.phase='pass';state.goal=side*LANE;state.target=front.key;state.until=now+7.5;
        }
      }
      // Never snap to an adjacent lane. A car already alongside continues
      // along its line instead of swapping right/left on every frame.
      const offsetError=state.goal-state.offset;
      state.offset+=clamp(offsetError*dt*3.4,-m(4.8)*dt,m(4.8)*dt);
      if(Math.abs(offsetError)<.12)state.offset=state.goal;
      let speedLimit=Infinity;
      if(front){
        const safe=m(3.5)+car.speed*.12+Math.max(0,gain)*.27;
        // A safety target applies until the car is physically clear laterally,
        // not just because its AI selected 'pass'. No nose-to-tail pushing.
        speedLimit=Math.max(0,front.speed+(front.ahead-safe)*1.45);
        // A nearly stopped car needs a little rolling speed for real
        // steering to work. Only allow it during an already selected pass,
        // pointing away from the obstruction with a full nose clearance.
        const yawAway=dot(car.noseX??car.fx,car.noseY??car.fy,-car.fy,car.fx);
        if(state.phase==='pass'&&front.speed<kmhToPxps(12)&&front.ahead>m(3.2)&&
          yawAway*Math.sign(state.goal)>.42&&yawAway*front.side<=0)
          speedLimit=Math.max(speedLimit,kmhToPxps(8));
      }
      // Drivers use different pedal pressure in clean air; a passing driver
      // commits normal full throttle. Never increase engine output or maxFwd.
      const throttle=state.phase==='pass'||drafting?1:[.86,.94,.88,1,.92,.89,.97][car.seat%7];
      return {offset:state.offset,speedLimit,throttle,phase:state.phase};
    },
    clear(){states.clear();}
  };
}
