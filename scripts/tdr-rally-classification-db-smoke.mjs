import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';

const {PGlite}=await import(process.env.TDR_PGLITE_MODULE||'@electric-sql/pglite');
const {RALLY_EDITIONS}=await import(process.env.TDR_RALLY_EDITION_MODULE||'../src/game/rally/rallyEditions.mjs');
const trackDir=new URL(process.env.TDR_RALLY_TRACK_DIR||'../src/game/tracks/library/',import.meta.url);
const migration=new URL('../supabase/migrations/20261209230400_tdr_rally_verified_classification.sql',import.meta.url);
const db=new PGlite();
const [A,B,C]=[1,2,3].map(n=>'10000000-1000-4000-8000-00000000000'+n);
const car='helix_spark', rev=RALLY_EDITIONS.find(e=>e.id==='isora').revision;
let count=100;
const sha=n=>createHash('sha256').update('verified-fixture:'+n).digest('hex');
const evidence=()=>['20000000-1000-4000-8000-'+String(++count).padStart(12,'0'),sha(count)];
async function rpc(name,args=[]){
  const q=await db.query('select public.tdr_rally_'+name+'('+args.map((_,i)=>'$'+(i+1)).join(',')+') as data',args);
  return q.rows[0]?.data;
}
async function as(id,role='authenticated',anonymous=false){
  await db.exec('reset role; set role '+role+';');
  await db.query("select set_config('request.jwt.claims',$1,false)",[JSON.stringify({sub:id,is_anonymous:anonymous})]);
}
const board=()=>rpc('classification',['isora',rev,car,25]);
const begin=(share=true,which=car)=>rpc('begin',['isora',rev,which,share]);

try {
  await db.exec(`
    create role anon;
    create role authenticated;
    create role service_role;
    create schema auth;
    grant usage on schema auth to authenticated,anon,service_role;
    create table auth.users(id uuid primary key);
    create table public.profiles(user_id uuid primary key references auth.users on delete cascade,nick text not null);
    create function auth.jwt() returns jsonb language sql stable as $$
      select coalesce(nullif(current_setting('request.jwt.claims',true),'')::jsonb,'{}'::jsonb)
    $$;
    create function auth.uid() returns uuid language sql stable as $$
      select (auth.jwt()->>'sub')::uuid
    $$;
  `);
  for(const id of [A,B,C])await db.query('insert into auth.users(id) values($1)',[id]);
  await db.query("insert into public.profiles values ($1,'Alba'),($2,'Bruno')",[A,B]);
  await db.exec(await readFile(migration,'utf8'));
  const serverManifest=(await db.query('select edition_id,edition_revision,stage_no,tc,track_id,route_sha256,distance_m from tdr_rally_timing.course order by edition_id,stage_no')).rows;
  assert.equal(serverManifest.length,27);
  for(const edition of RALLY_EDITIONS)for(const [i,s] of edition.stages.entries()){
    const data=await readFile(new URL(s.trackId+'/track.json',trackDir));
    assert.deepEqual(serverManifest.find(x=>x.track_id===s.trackId),{
      edition_id:edition.id,edition_revision:edition.revision,stage_no:i+1,tc:s.tc,track_id:s.trackId,
      route_sha256:createHash('sha256').update(data).digest('hex'),distance_m:s.distanceM
    });
  }

  await as(A,'anon');
  await assert.rejects(begin(),/permission denied/);
  await as(A,'authenticated',true);
  await assert.rejects(begin(),/Permanent account required/);
  await as(C);
  await assert.rejects(begin(),/Choose a public pilot name first/);
  const c=await begin(false);
  await as(A);
  const a=await begin();
  assert.equal(await begin(),a,'retry resumes the same attempt');
  await assert.rejects(begin(true,'avenir_gripline'),/Active attempt uses a different car/);
  await assert.rejects(begin(true,'forged_car'),/Unsupported factory car/);
  await assert.rejects(rpc('begin',['isora','2026-v0-a88d4fc86ededf4f',car]),/Unknown rally edition/);
  await assert.rejects(rpc('attempt',[c]),/Attempt unavailable/);
  assert.equal(await rpc('abandon',[c]),false);
  assert.equal(await rpc('withdraw',[c]),false);
  await assert.rejects(db.query('select * from tdr_rally_timing.attempts'),/permission denied/);
  assert.deepEqual(await board(),[]);
  const readA=await rpc('attempt',[a]);
  assert.equal(readA.nextStageNo,1);
  assert.equal(readA.totalMs,null);
  assert.ok(readA.stages.every(s=>s.elapsedMs===null));
  assert.deepEqual((await rpc('history',[20])).map(x=>x.id),[a]);

  const paths=serverManifest.filter(row=>row.edition_id==='isora');
  const args=(attempt,pilot,no,time=200000,penalty=0,proof=evidence(),splits=[50000,95000])=>{
    const row=paths[no-1];
    return [attempt,pilot,no,row.track_id,row.route_sha256,car,'factory-v1',...proof,time,penalty,splits];
  };
  await assert.rejects(rpc('accept_verified_stage',args(a,A,1)),/permission denied/);
  await assert.rejects(rpc('verification_context',[a,A]),/permission denied/);
  assert.equal((await rpc('attempt',[a])).nextStageNo,1);

  await as(null,'service_role');
  const cx=await rpc('verification_context',[a,A]);
  assert.equal(cx.stageNo,1);
  assert.equal(cx.routeSha256,paths[0].route_sha256);
  assert.equal(await rpc('verification_context',[a,B]),null);
  await assert.rejects(rpc('accept_verified_stage',args(a,B,1)),/Attempt unavailable/);
  await assert.rejects(rpc('accept_verified_stage',args(a,A,2)),/Only the next stage/);
  const wrongTrack=args(a,A,1);wrongTrack[3]=paths[1].track_id;
  await assert.rejects(rpc('accept_verified_stage',wrongTrack),/immutable rally rules/);
  const wrongProof=args(a,A,1);wrongProof[4]=sha(7);
  await assert.rejects(rpc('accept_verified_stage',wrongProof),/immutable rally rules/);
  const wrongFactory=args(a,A,1);wrongFactory[6]='upgraded';
  await assert.rejects(rpc('accept_verified_stage',wrongFactory),/immutable rally rules/);
  await assert.rejects(rpc('accept_verified_stage',args(a,A,1,1)),/Invalid verified timing/);
  await assert.rejects(rpc('accept_verified_stage',args(a,A,1,150000,0,evidence(),[400,200])),/Non-monotonic splits/);
  const proof=evidence(), first=args(a,A,1,200000,0,proof);
  assert.equal((await rpc('accept_verified_stage',first)).nextStageNo,2);
  assert.equal((await rpc('accept_verified_stage',first)).nextStageNo,2);
  await assert.rejects(rpc('accept_verified_stage',args(a,A,2,200000,0,proof)),/Evidence already used/);
  await assert.rejects(rpc('accept_verified_stage',args(c,C,1,200000,0,proof)),/Evidence already used/);
  assert.equal((await rpc('accept_verified_stage',args(a,A,2,130000,5000))).totalMs,null);

  await as(B);
  assert.deepEqual(await board(),[],'unfinished attempts excluded');
  assert.equal((await rpc('history',[20])).length,0);
  const b=await begin();
  await as(null,'service_role');
  const finalA=await rpc('accept_verified_stage',args(a,A,3,200000,1000));
  assert.equal(finalA.state,'completed');
  assert.equal(finalA.nextStageNo,null);
  assert.equal(finalA.totalMs,536000);
  assert.equal(finalA.stages[1].scoredMs,135000);
  assert.ok(!JSON.stringify(finalA).includes('evidence'));
  assert.equal(await rpc('verification_context',[a,A]),null);
  await assert.rejects(rpc('accept_verified_stage',args(a,A,3)),/Only the next stage/);
  for(const [i,t] of [180000,120000,236000].entries())await rpc('accept_verified_stage',args(b,B,i+1,t));
  for(const [i,t] of [100000,100000,140000].entries())await rpc('accept_verified_stage',args(c,C,i+1,t));

  await as(A);
  const aSecond=await begin();
  await as(null,'service_role');
  for(const [i,t] of [170000,120000,220000].entries())await rpc('accept_verified_stage',args(aSecond,A,i+1,t));
  await as(A);
  assert.deepEqual(await board(),[
    {place:1,nick:'Alba',totalMs:510000,isMe:true},
    {place:2,nick:'Bruno',totalMs:536000,isMe:false}
  ],'one best complete attempt per pilot, no private time or mixed stage records');
  assert.equal(await rpc('withdraw',[aSecond]),true);
  assert.deepEqual(await board(),[
    {place:1,nick:'Alba',totalMs:536000,isMe:true},
    {place:1,nick:'Bruno',totalMs:536000,isMe:false}
  ],'withdraw exposes next published result and ties share classification position');
  assert.deepEqual(await rpc('classification',['isora',rev,'avenir_gripline']),[]);
  const history=await rpc('history',[20]);
  assert.equal(history.length,2);
  const dropped=await begin(false,'avenir_gripline');
  assert.equal(await rpc('abandon',[dropped]),true);
  assert.equal((await rpc('attempt',[dropped])).state,'abandoned');
  await as(null,'service_role');
  await assert.rejects(rpc('accept_verified_stage',args(dropped,A,1)),/immutable rally rules/);
  await db.exec('reset role');
  await db.query('delete from auth.users where id=$1',[B]);
  await as(A);
  assert.equal((await board()).length,1);
  console.log('PASS isolated rally classification: 6 editions/27 exact stages, owner privacy, no public writes, ordered append-only verified times, penalties, complete attempts only, best result, opt-in and withdrawal');
}finally{await db.close();}
