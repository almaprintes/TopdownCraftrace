-- Additive, dormant until an authoritative rally verifier is deployed.
-- Static PWA clients can manage attempts but cannot write a single time.
-- A trusted worker must independently verify authenticated owner, one issued
-- attempt, the exact versioned physics and route, ordered gates and stopwatch.
-- Service credentials are never sent to or embedded in browsers.
create schema tdr_rally_timing;
revoke all on schema tdr_rally_timing from public,anon,authenticated,service_role;

create table tdr_rally_timing.editions (
  id text not null,
  revision text not null check (revision ~ '^[0-9]{4}-v[1-9][0-9]*-[0-9a-f]{16}$'),
  title text not null,
  stage_count smallint not null check (stage_count between 1 and 20),
  primary key (id,revision)
);
create table tdr_rally_timing.course (
  edition_id text not null,
  edition_revision text not null,
  stage_no smallint not null check (stage_no between 1 and 20),
  tc smallint not null check (tc>0),
  track_id text not null,
  route_sha256 text not null check (route_sha256 ~ '^[0-9a-f]{64}$'),
  distance_m integer not null check (distance_m>0),
  primary key (edition_id,edition_revision,stage_no),
  unique (edition_id,edition_revision,track_id),
  foreign key (edition_id,edition_revision) references tdr_rally_timing.editions
);
create table tdr_rally_timing.attempts (
  id uuid primary key default gen_random_uuid(),
  pilot_id uuid not null references auth.users(id) on delete cascade,
  edition_id text not null,
  edition_revision text not null,
  car_id text not null,
  ruleset_id text not null default 'factory-v1' check (ruleset_id='factory-v1'),
  publish boolean not null default false,
  state text not null default 'running' check (state in ('running','completed','abandoned')),
  next_stage_no smallint not null default 1 check (next_stage_no between 1 and 21),
  created_at timestamptz not null default clock_timestamp(),
  completed_at timestamptz,
  total_ms bigint,
  check (((state='completed') = (total_ms is not null)) and
    ((state='completed') = (completed_at is not null))),
  foreign key (edition_id,edition_revision) references tdr_rally_timing.editions
);
-- Also serializes concurrent start requests (one live attempt per edition).
create unique index rally_one_running_attempt on tdr_rally_timing.attempts
  (pilot_id,edition_id,edition_revision) where state='running';
create index rally_public_best_attempt on tdr_rally_timing.attempts
  (edition_id,edition_revision,car_id,pilot_id,total_ms,completed_at,id)
  where state='completed' and publish;
create index rally_own_history on tdr_rally_timing.attempts (pilot_id,created_at desc,id);
create table tdr_rally_timing.stage_times (
  attempt_id uuid not null references tdr_rally_timing.attempts on delete cascade,
  stage_no smallint not null check (stage_no between 1 and 20),
  evidence_id uuid not null unique,
  evidence_sha256 text not null unique check (evidence_sha256 ~ '^[0-9a-f]{64}$'),
  elapsed_ms integer not null check (elapsed_ms between 1000 and 7200000),
  penalty_ms integer not null check (penalty_ms between 0 and 7200000),
  scored_ms integer generated always as (elapsed_ms+penalty_ms) stored,
  splits_ms integer[] not null,
  verified_at timestamptz not null default clock_timestamp(),
  primary key (attempt_id,stage_no)
);
alter table tdr_rally_timing.editions enable row level security;
alter table tdr_rally_timing.course enable row level security;
alter table tdr_rally_timing.attempts enable row level security;
alter table tdr_rally_timing.stage_times enable row level security;
revoke all on all tables in schema tdr_rally_timing from public,anon,authenticated,service_role;

-- Immutable catalogue mirrored from rallyEditions.mjs; smoke tests check every row.
insert into tdr_rally_timing.editions (id,revision,title,stage_count) values
  ('isora','2026-v1-48183ecccf011882','Rally Guía de Isora',3),
  ('granadilla','2026-v1-b76a3ec30f0db51e','Rally Villa de Granadilla',3),
  ('laguna','2026-v1-91c037d5fffc0b3d','Rally Ciudad de La Laguna',6),
  ('adeje','2026-v1-5764ac4b95185797','Rally Villa de Adeje',6),
  ('norte','2026-v1-3a62ef011feb1925','Rally Orvecame Norte',4),
  ('isla','2026-v1-e6dac71a2a7a9f91','Rally Isla Tenerife',5);
insert into tdr_rally_timing.course (edition_id,edition_revision,stage_no,tc,track_id,route_sha256,distance_m) values
  ('isora','2026-v1-48183ecccf011882',1,1,'rally-isora-cueva-polvo','ca492d19bb3ba0fca5ad851594d14fb4c935d1d03443491e2dd2d02186c3f8c9',6630),
  ('isora','2026-v1-48183ecccf011882',2,2,'rally-isora-aripe-chio','9a5074bc028fbad6f02eeb7a4e88b78c588b25243ca19a52b95604190cab46ba',6050),
  ('isora','2026-v1-48183ecccf011882',3,3,'rally-isora-alcala-playa-san-juan','c902860ea181db43e3a503ad06e6364bf1ad9cdac3c2b0d8380cb1cc1f14b745',13600),
  ('granadilla','2026-v1-b76a3ec30f0db51e',1,1,'rally-granadilla-atogo','2ffe037e28bb10abc527f0b86b586930c454f1ddcb77b7ad4e7b2fd0b47c2b44',6510),
  ('granadilla','2026-v1-b76a3ec30f0db51e',2,2,'rally-granadilla-fronton-martela','a6a09a631c1dba62ad651b8c5359ae6e60ac1a7e8c50aeadaa65c2cde6626771',18960),
  ('granadilla','2026-v1-b76a3ec30f0db51e',3,3,'rally-granadilla-la-cisnera','0f796efe7059c9827413c697d7fd9b8ace665629b8aed62a6842509433d22439',10190),
  ('laguna','2026-v1-91c037d5fffc0b3d',1,1,'rally-laguna-boqueron-valle-guerra','a97e068dd4eba94ff46a325d96e67e4444bf3fc02383d358c13154f45f24b2a2',7670),
  ('laguna','2026-v1-91c037d5fffc0b3d',2,2,'rally-laguna-tejina-socorro','70372eefff16d40efb6c38f2f7d623a29c637c9e9c98df4710e00f950650f062',4700),
  ('laguna','2026-v1-91c037d5fffc0b3d',3,3,'rally-laguna-villa-tegueste','f9f8f312fffdbcba6f9f6c271c92d805472131c255d8769171aebc5d66b22bc3',10200),
  ('laguna','2026-v1-91c037d5fffc0b3d',4,4,'rally-laguna-valle-guerra','007f223d032c8f141f719ffe068048c47e63e3d57b78fa5a5c2bac9ed99f19c0',14930),
  ('laguna','2026-v1-91c037d5fffc0b3d',5,5,'rally-laguna-tacoronte-rosario','5795e824b3f0c530d6adc75aace575889c810e01a6b5161a5f7537338605d5c4',8400),
  ('laguna','2026-v1-91c037d5fffc0b3d',6,9,'rally-laguna-candelaria','fee148ffbb550b0e97d04411050cdffdb375072023ccd734651dbe93b481dee2',8370),
  ('adeje','2026-v1-5764ac4b95185797',1,1,'rally-adeje-costa-adeje','346e05e8103be293c8751d5bb8bba55b1cf5e8d55b2721308318d38706bbf2dd',8360),
  ('adeje','2026-v1-5764ac4b95185797',2,2,'rally-adeje-arona-san-miguel-vilaflor','a76543649153eadaf2a7e59c9398d7f53c5f3c82074f3d53bddf246cfaf4b61f',19650),
  ('adeje','2026-v1-5764ac4b95185797',3,6,'rally-adeje-karting-club-tenerife-recalvi-short','31b41ab483b8887fe4e816017dcb3bd0489a231ea0186acf89f629c37df68d35',1790),
  ('adeje','2026-v1-5764ac4b95185797',4,7,'rally-adeje-atogo','aa449c059d3a6943d3037caed8c198a13024f3fa9b2ad2f90452dbe7124bdd6a',6500),
  ('adeje','2026-v1-5764ac4b95185797',5,8,'rally-adeje-granadilla-vilaflor','86b4e2e3c58c71a519bff8da65ab4124a29f0fcd0972209d75f855815fe97f8d',7850),
  ('adeje','2026-v1-5764ac4b95185797',6,9,'rally-adeje-guia-de-isora-repsol','14b100941bd034a43226cd3ae8581b2326574febd7e4b92c4ff19a778d11fe13',8650),
  ('norte','2026-v1-3a62ef011feb1925',1,1,'rally-norte-los-realejos-aguamansa','efc28a9ad5d912aee7d6c313352b12358951fa895bc4d21ab0e20c76c57550b8',19950),
  ('norte','2026-v1-3a62ef011feb1925',2,2,'rally-norte-la-corona-montefrio-llanito-perera','57b560881e1b116d474116bc1997442ddd3ee0aa5f932d3f76a492e07d2dfab5',19220),
  ('norte','2026-v1-3a62ef011feb1925',3,3,'rally-norte-el-amparo-la-montaneta-el-tanque','eb3cda4d49741b002926a507ca4840514c027d2223d3f55982379bff4850c344',11480),
  ('norte','2026-v1-3a62ef011feb1925',4,4,'rally-norte-san-juan-de-la-rambla','22d89f3e22cfe65023d67b671f197b24a4d36d6a905457a5e1d5ca7b19f21cdf',8620),
  ('isla','2026-v1-e6dac71a2a7a9f91',1,1,'rally-isla-tabaiba-igueste','257ad277d0709b9e6bb92d8026227710cf0121c48d04194b420eee8090c0d889',7360),
  ('isla','2026-v1-e6dac71a2a7a9f91',2,2,'rally-isla-poris-arico-viejo','e2c8f6497d008d708eaac77a1465b29aad4efdbc655fc33eb1dbc0b7879d96ee',13770),
  ('isla','2026-v1-e6dac71a2a7a9f91',3,3,'rally-isla-icor-fasnia','0b2ebf9726fff4d707a2d6ad93c42228c29f58874125898ac99b8b45d0fa025b',11200),
  ('isla','2026-v1-e6dac71a2a7a9f91',4,6,'rally-isla-arafo-los-loros','03b1fe053c08fda8c8513801a65df4e53e4a1f8392650954b6088b1834fac7f5',13060),
  ('isla','2026-v1-e6dac71a2a7a9f91',5,7,'rally-isla-la-esperanza-casas-altas','4f94a1808c055dafd35f66d99c4ec7aba06c478191fbe288452f4cd3375a640a',8340);

-- Used only from explicitly scoped definer endpoints; no direct access.
create function tdr_rally_timing.permanent_uid() returns uuid
language plpgsql stable security invoker set search_path='' as $$
declare uid uuid := auth.uid();
begin
  if uid is null or coalesce(auth.jwt()->>'is_anonymous','false')='true' then
    raise exception 'Permanent account required' using errcode='42501';
  end if;
  return uid;
end $$;

create function tdr_rally_timing.attempt_payload(a tdr_rally_timing.attempts) returns jsonb
language sql stable security invoker set search_path='' as $$
  select jsonb_build_object('id',a.id,'edition',a.edition_id,'revision',a.edition_revision,
    'carId',a.car_id,'ruleset',a.ruleset_id,'state',a.state,
    'publish',a.publish,'createdAt',a.created_at,'completedAt',a.completed_at,'totalMs',a.total_ms,
    'nextStageNo',case when a.state='running' then a.next_stage_no end,
    'stages',(
      select coalesce(jsonb_agg(jsonb_build_object('stageNo',c.stage_no,'tc',c.tc,'trackId',c.track_id,
        'routeRevision',left(c.route_sha256,16),'distanceM',c.distance_m,
        'elapsedMs',s.elapsed_ms,'penaltyMs',s.penalty_ms,'scoredMs',s.scored_ms,
        'splitsMs',s.splits_ms) order by c.stage_no),'[]'::jsonb)
      from tdr_rally_timing.course c
      left join tdr_rally_timing.stage_times s on s.attempt_id=a.id and s.stage_no=c.stage_no
      where c.edition_id=a.edition_id and c.edition_revision=a.edition_revision));
$$;
revoke all on all functions in schema tdr_rally_timing from public,anon,authenticated,service_role;

create function public.tdr_rally_begin(p_edition text,p_revision text,p_car text,p_publish boolean default false) returns uuid
language plpgsql security definer set search_path='' as $$
declare uid uuid := tdr_rally_timing.permanent_uid(); a tdr_rally_timing.attempts;
begin
  if not exists (select 1 from tdr_rally_timing.editions where id=p_edition and revision=p_revision)
    then raise exception 'Unknown rally edition'; end if;
  -- Freeze a factory-spec car to compare like with like. No browser upgrade or
  -- custom car IDs may define competitive categories.
  if p_car is null or p_car not in ('helix_spark','helix_comet','helix_pulse','helix_vortex',
    'crown_axis','crown_cuper','crown_vector','crown_equinox','avenir_gripline','avenir_apex',
    'avenir_torque','veloce_flash','veloce_surge','veloce_photon','veloce_juanicar_c220',
    'forge_hammer','forge_anvil','forge_colossus') then
    raise exception 'Unsupported factory car';
  end if;
  if p_publish is true and not exists (select 1 from public.profiles where user_id=uid)
    then raise exception 'Choose a public pilot name first'; end if;
  insert into tdr_rally_timing.attempts (pilot_id,edition_id,edition_revision,car_id,publish)
    values (uid,p_edition,p_revision,p_car,coalesce(p_publish,false))
    on conflict (pilot_id,edition_id,edition_revision) where state='running' do nothing
    returning * into a;
  if not found then
    select * into a from tdr_rally_timing.attempts
      where pilot_id=uid and edition_id=p_edition and edition_revision=p_revision and state='running';
    if not found then raise exception 'Attempt changed: retry'; end if;
    if a.car_id<>p_car then raise exception 'Active attempt uses a different car'; end if;
  end if;
  return a.id;
end $$;

create function public.tdr_rally_attempt(p_attempt uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare uid uuid := tdr_rally_timing.permanent_uid(); a tdr_rally_timing.attempts;
begin
  select * into a from tdr_rally_timing.attempts where id=p_attempt and pilot_id=uid;
  if not found then raise exception 'Attempt unavailable' using errcode='42501'; end if;
  return tdr_rally_timing.attempt_payload(a);
end $$;

create function public.tdr_rally_abandon(p_attempt uuid) returns boolean
language plpgsql security definer set search_path='' as $$
declare uid uuid := tdr_rally_timing.permanent_uid();
begin
  update tdr_rally_timing.attempts set state='abandoned',publish=false
    where id=p_attempt and pilot_id=uid and state='running';
  return found;
end $$;

create function public.tdr_rally_withdraw(p_attempt uuid) returns boolean
language plpgsql security definer set search_path='' as $$
declare uid uuid := tdr_rally_timing.permanent_uid();
begin
  update tdr_rally_timing.attempts set publish=false where id=p_attempt and pilot_id=uid and publish;
  return found;
end $$;

create function public.tdr_rally_history(p_limit integer default 20) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare uid uuid := tdr_rally_timing.permanent_uid();
begin
  return (select coalesce(jsonb_agg(tdr_rally_timing.attempt_payload(x)
      order by x.created_at desc,x.id),'[]'::jsonb)
    from (select a.* from tdr_rally_timing.attempts a where a.pilot_id=uid
      order by a.created_at desc,a.id limit greatest(1,least(100,coalesce(p_limit,20)))) x);
end $$;

create function public.tdr_rally_classification(p_edition text,p_revision text,p_car text,p_limit integer default 25) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare uid uuid := tdr_rally_timing.permanent_uid();
begin
  return (with best as (
    select distinct on (a.pilot_id) a.id,a.total_ms,a.completed_at,a.pilot_id,p.nick
    from tdr_rally_timing.attempts a
    join public.profiles p on p.user_id=a.pilot_id
    where a.edition_id=p_edition and a.edition_revision=p_revision and a.car_id=p_car
      and a.state='completed' and a.publish
    order by a.pilot_id,a.total_ms,a.completed_at,a.id
  ), ranked as (
    select rank() over (order by total_ms) as place,best.*
    from best
    order by total_ms,completed_at,id limit greatest(1,least(100,coalesce(p_limit,25)))
  )
  select coalesce(jsonb_agg(jsonb_build_object('place',place,'nick',nick,
    'totalMs',total_ms,'isMe',pilot_id=uid) order by total_ms,completed_at,id),'[]'::jsonb)
    from ranked);
end $$;

-- The worker resolves server-issued attempt/owner and compares the actual
-- verified submission with its full route digest and rules before ingestion.
create function public.tdr_rally_verification_context(p_attempt uuid,p_pilot uuid) returns jsonb
language sql stable security definer set search_path='' as $$
  select jsonb_build_object('attemptId',a.id,'pilotId',a.pilot_id,'carId',a.car_id,'ruleset',a.ruleset_id,
    'edition',a.edition_id,'revision',a.edition_revision,'stageNo',c.stage_no,'trackId',c.track_id,
    'routeSha256',c.route_sha256,'distanceM',c.distance_m,'createdAt',a.created_at)
  from tdr_rally_timing.attempts a
  join tdr_rally_timing.course c on c.edition_id=a.edition_id and c.edition_revision=a.edition_revision
    and c.stage_no=a.next_stage_no
  where a.id=p_attempt and a.pilot_id=p_pilot and a.state='running';
$$;

-- An opaque evidence UUID and full digest identify a verified, attempt-bound
-- envelope. Replays of the exact accepted result are idempotent, but the same
-- evidence never advances a second stage or applies to a second attempt.
create function public.tdr_rally_accept_verified_stage(
  p_attempt uuid,p_pilot uuid,p_stage_no integer,p_track text,p_route_sha256 text,
  p_car text,p_ruleset text,p_evidence uuid,p_evidence_sha256 text,
  p_elapsed_ms integer,p_penalty_ms integer default 0,p_splits_ms integer[] default '{}'::integer[]
) returns jsonb language plpgsql security definer set search_path='' as $$
declare a tdr_rally_timing.attempts; c tdr_rally_timing.course; prev tdr_rally_timing.stage_times;
  n integer; current_split integer; previous_split integer:=0;
begin
  select * into a from tdr_rally_timing.attempts where id=p_attempt and pilot_id=p_pilot for update;
  if not found then raise exception 'Attempt unavailable'; end if;
  select * into c from tdr_rally_timing.course
    where edition_id=a.edition_id and edition_revision=a.edition_revision and stage_no=p_stage_no;
  if not found or p_track is distinct from c.track_id or p_route_sha256 is distinct from c.route_sha256 or
    p_car is distinct from a.car_id or p_ruleset is distinct from a.ruleset_id then
    raise exception 'Evidence does not match immutable rally rules';
  end if;
  select * into prev from tdr_rally_timing.stage_times where evidence_id=p_evidence;
  if found then
    if (prev.attempt_id,prev.stage_no,prev.evidence_sha256,prev.elapsed_ms,prev.penalty_ms,prev.splits_ms)
      is distinct from (a.id,c.stage_no,p_evidence_sha256,p_elapsed_ms,p_penalty_ms,p_splits_ms)
      then raise exception 'Evidence already used'; end if;
    return tdr_rally_timing.attempt_payload(a);
  end if;
  if a.state<>'running' or p_stage_no is distinct from a.next_stage_no::integer
    then raise exception 'Only the next stage can be recorded'; end if;
  if p_evidence is null or p_evidence_sha256 is null or p_evidence_sha256 !~ '^[0-9a-f]{64}$' or
    p_elapsed_ms is null or p_elapsed_ms not between greatest(1000,c.distance_m*10) and 7200000 or
    p_penalty_ms is null or p_penalty_ms not between 0 and 7200000 or
    p_splits_ms is null or cardinality(p_splits_ms)>12 or coalesce(array_ndims(p_splits_ms),1)<>1 then
    raise exception 'Invalid verified timing payload';
  end if;
  foreach current_split in array p_splits_ms loop
    if current_split is null or current_split<=previous_split or current_split>=p_elapsed_ms then
      raise exception 'Non-monotonic splits';
    end if;
    previous_split:=current_split;
  end loop;
  insert into tdr_rally_timing.stage_times (attempt_id,stage_no,evidence_id,evidence_sha256,elapsed_ms,penalty_ms,splits_ms)
    values (a.id,c.stage_no,p_evidence,p_evidence_sha256,p_elapsed_ms,p_penalty_ms,p_splits_ms);
  select stage_count into strict n from tdr_rally_timing.editions
    where id=a.edition_id and revision=a.edition_revision;
  if c.stage_no=n then
    update tdr_rally_timing.attempts set state='completed',next_stage_no=n+1,completed_at=clock_timestamp(),
      total_ms=(select sum(scored_ms) from tdr_rally_timing.stage_times where attempt_id=a.id)
      where id=a.id returning * into a;
  else
    update tdr_rally_timing.attempts set next_stage_no=c.stage_no+1
      where id=a.id returning * into a;
  end if;
  return tdr_rally_timing.attempt_payload(a);
end $$;

revoke all on function public.tdr_rally_begin(text,text,text,boolean),
  public.tdr_rally_attempt(uuid),public.tdr_rally_abandon(uuid),public.tdr_rally_withdraw(uuid),
  public.tdr_rally_history(integer),public.tdr_rally_classification(text,text,text,integer),
  public.tdr_rally_verification_context(uuid,uuid),
  public.tdr_rally_accept_verified_stage(uuid,uuid,integer,text,text,text,text,uuid,text,integer,integer,integer[])
  from public,anon,authenticated,service_role;
grant execute on function public.tdr_rally_begin(text,text,text,boolean),
  public.tdr_rally_attempt(uuid),public.tdr_rally_abandon(uuid),public.tdr_rally_withdraw(uuid),
  public.tdr_rally_history(integer),public.tdr_rally_classification(text,text,text,integer)
  to authenticated;
grant execute on function public.tdr_rally_verification_context(uuid,uuid),
  public.tdr_rally_accept_verified_stage(uuid,uuid,integer,text,text,text,text,uuid,text,integer,integer,integer[])
  to service_role;
