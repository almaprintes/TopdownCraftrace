-- Private asynchronous competition history. Additive; no changes to Live4,
-- public leaderboards, existing records, or transient position retention.
create table public.tdr_competitions (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid references auth.users(id) on delete set null,
  title text not null check (char_length(btrim(title)) between 1 and 80),
  kind text not null check (kind in ('challenge','championship')),
  rematch_of uuid references public.tdr_competitions(id) on delete set null,
  created_at timestamptz not null default now(),
  deadline timestamptz not null check (deadline > created_at),
  closed_at timestamptz check (closed_at is null or closed_at >= deadline)
);
create table public.tdr_competition_members (
  competition_id uuid not null references public.tdr_competitions(id),
  pilot_id uuid not null references auth.users(id) on delete cascade,
  nick text not null check (char_length(btrim(nick)) between 1 and 40),
  joined_at timestamptz not null default now(),
  primary key (competition_id,pilot_id)
);
create index tdr_competition_member_pilot_idx on public.tdr_competition_members(pilot_id,competition_id);
create table public.tdr_competition_stages (
  competition_id uuid not null references public.tdr_competitions(id),
  stage_no integer not null check (stage_no between 1 and 20),
  track_id text not null check (char_length(track_id) between 1 and 100),
  track_name text not null check (char_length(track_name) between 1 and 120),
  car_id text not null check (char_length(car_id) between 1 and 100),
  ruleset_id text not null check (char_length(ruleset_id) between 1 and 140),
  primary key (competition_id,stage_no)
);
create table public.tdr_competition_results (
  id uuid primary key default gen_random_uuid(),
  competition_id uuid not null,
  stage_no integer not null,
  pilot_id uuid references auth.users(id) on delete set null,
  elapsed_ms integer not null check (elapsed_ms between 1000 and 7200000),
  penalty_ms integer not null default 0 check (penalty_ms between 0 and 7200000),
  scored_ms integer generated always as (elapsed_ms + penalty_ms) stored,
  validated_attempt_id uuid not null unique,
  recorded_at timestamptz not null default statement_timestamp(),
  foreign key (competition_id,stage_no) references public.tdr_competition_stages(competition_id,stage_no)
);
create index tdr_competition_result_classification_idx on public.tdr_competition_results
  (competition_id,pilot_id,stage_no,scored_ms,recorded_at,id);
create table public.tdr_competition_classifications (
  competition_id uuid not null references public.tdr_competitions(id),
  -- Entry identity, independent of the lifetime of the account.
  entry_id uuid not null default gen_random_uuid(),
  pilot_id uuid references auth.users(id) on delete set null,
  nick text not null,
  place integer check (place is null or place > 0),
  total_ms bigint check (total_ms is null or total_ms > 0),
  stages jsonb not null check (jsonb_typeof(stages)='array'),
  primary key (competition_id,entry_id),
  unique (competition_id,pilot_id)
);
create index tdr_competition_classification_pilot_idx
  on public.tdr_competition_classifications(pilot_id,competition_id);

create index tdr_competition_owner_idx on public.tdr_competitions(owner_id);
create index tdr_competition_rematch_idx on public.tdr_competitions(rematch_of);
create index tdr_competition_result_pilot_idx on public.tdr_competition_results(pilot_id);

alter table public.tdr_competitions enable row level security;
alter table public.tdr_competition_members enable row level security;
alter table public.tdr_competition_stages enable row level security;
alter table public.tdr_competition_results enable row level security;
alter table public.tdr_competition_classifications enable row level security;
revoke all on public.tdr_competitions,public.tdr_competition_members,public.tdr_competition_stages,
  public.tdr_competition_results,public.tdr_competition_classifications from public,anon,authenticated;
grant select on public.tdr_competitions,public.tdr_competition_members,public.tdr_competition_stages,
  public.tdr_competition_classifications to authenticated;
grant select,insert,update on public.tdr_competitions to service_role;
grant select,insert on public.tdr_competition_members,public.tdr_competition_stages,
  public.tdr_competition_results,public.tdr_competition_classifications to service_role;

create policy tdr_competition_my_memberships on public.tdr_competition_members
  for select to authenticated using (pilot_id=(select auth.uid()));
create policy tdr_competition_member_event on public.tdr_competitions
  for select to authenticated using (id in (select competition_id from public.tdr_competition_members));
create policy tdr_competition_member_stages on public.tdr_competition_stages
  for select to authenticated using (competition_id in (select competition_id from public.tdr_competition_members));
create policy tdr_competition_member_classification on public.tdr_competition_classifications
  for select to authenticated using (competition_id in (select competition_id from public.tdr_competition_members));

-- No browser writes. A trusted ingestion path must validate a run against the
-- immutable stage ruleset before storing it. Lock the event against finalization.
create function public.tdr_check_competition_result() returns trigger
  language plpgsql security invoker set search_path='' as $$
declare event public.tdr_competitions;
begin
  select * into event from public.tdr_competitions where id=new.competition_id for update;
  new.recorded_at := clock_timestamp();
  if event.id is null or event.closed_at is not null or new.recorded_at>=event.deadline then
    raise exception 'Competition closed';
  end if;
  if not exists (select 1 from public.tdr_competition_members
      where competition_id=new.competition_id and pilot_id=new.pilot_id) then
    raise exception 'Competition membership required';
  end if;
  return new;
end $$;
revoke all on function public.tdr_check_competition_result() from public,anon,authenticated;
grant execute on function public.tdr_check_competition_result() to service_role;
create trigger tdr_check_competition_result before insert on public.tdr_competition_results
  for each row execute function public.tdr_check_competition_result();

create function public.tdr_finalize_competition(p_id uuid) returns boolean
  language plpgsql security invoker set search_path='' as $$
declare event public.tdr_competitions;
begin
  select * into event from public.tdr_competitions where id=p_id for update;
  if not found or event.closed_at is not null or clock_timestamp()<event.deadline then return false; end if;
  insert into public.tdr_competition_classifications
    (competition_id,pilot_id,nick,place,total_ms,stages)
  with selected as (
    select distinct on (pilot_id,stage_no) pilot_id,stage_no,elapsed_ms,penalty_ms,scored_ms
    from public.tdr_competition_results
    where competition_id=p_id and recorded_at<event.deadline and pilot_id is not null
    order by pilot_id,stage_no,scored_ms,recorded_at,id
  ), summary as (
    select member.pilot_id,member.nick,
      case when count(best.stage_no)=count(stage.stage_no) and count(stage.stage_no)>0
        then sum(best.scored_ms) end as total_ms,
      coalesce(jsonb_agg(jsonb_build_object('stageNo',stage.stage_no,'elapsedMs',best.elapsed_ms,
        'penaltyMs',best.penalty_ms,'scoredMs',best.scored_ms) order by stage.stage_no)
        filter (where stage.stage_no is not null),'[]'::jsonb) as stages
    from public.tdr_competition_members member
    left join public.tdr_competition_stages stage on stage.competition_id=member.competition_id
    left join selected best on best.pilot_id=member.pilot_id and best.stage_no=stage.stage_no
    where member.competition_id=p_id
    group by member.pilot_id,member.nick
  )
  select p_id,pilot_id,nick,
    case when total_ms is not null then (rank() over (order by total_ms nulls last))::integer end,
    total_ms,stages
  from summary;
  update public.tdr_competitions set closed_at=clock_timestamp() where id=p_id;
  return true;
end $$;
revoke all on function public.tdr_finalize_competition(uuid) from public,anon,authenticated;
grant execute on function public.tdr_finalize_competition(uuid) to service_role;

-- Derived from the participant's visible finalized results, not duplicate counters.
create view public.tdr_my_pilot_palmares with (security_invoker=true) as
with classified as (
  select competition_id,count(place) as finishers from public.tdr_competition_classifications
  group by competition_id
)
select count(*) as participations,
  count(*) filter (where c.place is not null) as finishes,
  count(*) filter (where c.place=1 and classified.finishers>=2) as wins,
  count(*) filter (where c.place<=3 and classified.finishers>=2) as podiums
from public.tdr_competition_classifications c
join classified using (competition_id)
where c.pilot_id=(select auth.uid());
revoke all on public.tdr_my_pilot_palmares from public,anon,authenticated;
grant select on public.tdr_my_pilot_palmares to authenticated;
