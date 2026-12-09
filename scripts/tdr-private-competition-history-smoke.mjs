import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
const { PGlite } = await import(process.env.TDR_PGLITE_MODULE || '@electric-sql/pglite');
const location = new URL('../supabase/migrations/20261209170413_tdr_private_competition_history.sql', import.meta.url);
const db = new PGlite();
const A='00000000-0000-0000-0000-000000000001', B='00000000-0000-0000-0000-000000000002',
  C='00000000-0000-0000-0000-000000000003', D='00000000-0000-0000-0000-000000000004';
const ID='10000000-0000-0000-0000-000000000001', rematch='10000000-0000-0000-0000-000000000002';
const [a,b,c,d,i,r]=[A,B,C,D,ID,rematch].map(x=>"'"+x+"'");
const rows = async sql=>(await db.query(sql)).rows;
try {
  await db.exec(`
    create role anon; create role authenticated; create role service_role bypassrls;
    create schema auth; create table auth.users(id uuid primary key);
    create function auth.uid() returns uuid language sql stable as $$
      select nullif(current_setting('test.uid',true),'')::uuid
    $$;
    grant usage on schema auth to authenticated, service_role;
    insert into auth.users values (${a}),(${b}),(${c}),(${d});
  `);
  await db.exec(await readFile(location,'utf8'));
  await db.exec(`set role service_role;
    insert into public.tdr_competitions(id,owner_id,title,kind,created_at,deadline)
      values (${i},${a},'Rally del fin de semana','championship',now()-interval '1 day',now()+interval '1 hour');
    insert into public.tdr_competition_members(competition_id,pilot_id,nick)
      values (${i},${a},'A'),(${i},${b},'B'),(${i},${c},'C');
    insert into public.tdr_competition_stages values
      (${i},1,'poris','Porís–Arico Viejo','gripline','poris:v1'),
      (${i},2,'aripe','Aripe–Chío','gripline','aripe:v1');
  `);
  const result = (p,stage,time,penalty,token)=>`insert into public.tdr_competition_results
    (competition_id,stage_no,pilot_id,elapsed_ms,penalty_ms,validated_attempt_id)
    values (${i},${stage},${p},${time},${penalty},${token || 'gen_random_uuid()'})`;
  await assert.rejects(db.exec(result(d,1,1000,0)),/membership required/);
  const proof="'20000000-0000-0000-0000-000000000003'";
  await db.exec(result(a,1,100000,5000,proof));
  await assert.rejects(db.exec(result(a,2,1000,0,proof)),/duplicate key/);
  for (const [p,s,t,x] of [[a,1,103000,0],[a,2,90000,0],[b,1,102000,0],[b,2,92500,0],[c,1,95000,0]]) {
    await db.exec(result(p,s,t,x));
  }
  assert.equal((await rows(`select public.tdr_finalize_competition(${i}) as done`))[0].done,false);
  await db.exec(`update public.tdr_competitions set deadline=clock_timestamp() where id=${i}`);
  assert.equal((await rows(`select public.tdr_finalize_competition(${i}) as done`))[0].done,true);
  assert.equal((await rows(`select public.tdr_finalize_competition(${i}) as done`))[0].done,false);
  await assert.rejects(db.exec(result(a,1,1000,0)),/Competition closed/);
  await db.exec(`insert into public.tdr_competitions (id,owner_id,title,kind,rematch_of,deadline)
    values (${r},${a},'Revancha','championship',${i},now()+interval '1 day');
    insert into public.tdr_competition_members(competition_id,pilot_id,nick)
      values (${r},${a},'A'),(${r},${b},'B'); reset role;
    set role authenticated; select set_config('test.uid',${a},false);`);
  const board=await rows(`select nick,place,total_ms,stages from public.tdr_competition_classifications
    where competition_id=${i} order by place nulls last`);
  assert.deepEqual(board.map(x=>[x.nick,x.place,x.total_ms]),[['A',1,193000],['B',2,194500],['C',null,null]]);
  assert.equal(board[0].stages[0].elapsedMs,103000);
  assert.equal(board[2].stages[1].elapsedMs,null);
  assert.deepEqual((await rows('select * from public.tdr_my_pilot_palmares'))[0],
    {participations:1,finishes:1,wins:1,podiums:1});
  assert.equal((await rows('select id from public.tdr_competitions')).length,2);
  assert.equal((await rows('select * from public.tdr_competition_members')).length,2);
  await assert.rejects(db.exec(result(a,1,1000,0)),/permission denied/);
  await assert.rejects(rows(`select public.tdr_finalize_competition(${r})`),/permission denied/);
  await db.exec(`select set_config('test.uid',${d},false)`);
  assert.equal((await rows('select id from public.tdr_competitions')).length,0);
  assert.equal((await rows('select * from public.tdr_competition_stages')).length,0);
  assert.equal((await rows('select * from public.tdr_competition_classifications')).length,0);
  assert.deepEqual((await rows('select * from public.tdr_my_pilot_palmares'))[0],
    {participations:0,finishes:0,wins:0,podiums:0});
  await db.exec('reset role; set role anon');
  await assert.rejects(rows('select * from public.tdr_competitions'),/permission denied/);
  console.log('Private competition history: penalty-aware ranking, incomplete pilot, retries, rematch, persistent palmares and member-only reads verified.');
} finally {
  await db.close();
}
