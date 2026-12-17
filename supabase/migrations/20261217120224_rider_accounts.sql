-- Rider accounts (TODO 13.1, KB §5, §12): a rider's login, linked to her
-- athlete. Riders are not staff, so every is_staff() and has_role() policy
-- keeps them out; they get access only through rider policies (13.2, 13.4).
-- Accounts are created and removed by the rider-access Edge Function, on the
-- coach's request, with the service role.

-- table ---------------------------------------------------------------------

create table public.rider_accounts (
  user_id uuid primary key references auth.users (id) on delete cascade,
  athlete_id text not null unique references public.athletes (id) on delete cascade,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);

comment on table public.rider_accounts is
  'One login per rider, created by the coach; riders see only the rider portal.';

alter table public.rider_accounts enable row level security;

revoke all on public.rider_accounts from anon;
revoke insert, update, delete, truncate on public.rider_accounts from authenticated;

-- A login is either staff or a rider, never both.

create function public.guard_staff_or_rider()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_table_name = 'rider_accounts'
     and exists (select 1 from public.staff where user_id = new.user_id) then
    raise exception 'user % is staff and cannot be a rider', new.user_id
      using errcode = '23514';
  end if;
  if tg_table_name = 'staff'
     and exists (select 1 from public.rider_accounts where user_id = new.user_id) then
    raise exception 'user % is a rider and cannot be staff', new.user_id
      using errcode = '23514';
  end if;
  return new;
end;
$$;

revoke execute on function public.guard_staff_or_rider() from public, anon, authenticated;

create trigger rider_accounts_not_staff
  before insert or update of user_id on public.rider_accounts
  for each row execute function public.guard_staff_or_rider();

create trigger staff_not_rider
  before insert or update of user_id on public.staff
  for each row execute function public.guard_staff_or_rider();

-- helpers -------------------------------------------------------------------

create function public.is_rider()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.rider_accounts where user_id = (select auth.uid())
  );
$$;

create function public.current_athlete_id()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select athlete_id from public.rider_accounts where user_id = (select auth.uid());
$$;

comment on function public.is_rider() is
  'True when the current user has a rider account.';
comment on function public.current_athlete_id() is
  'The signed-in rider''s athlete id; null for staff and everyone else.';

revoke execute on function public.is_rider() from public, anon;
revoke execute on function public.current_athlete_id() from public, anon;
grant execute on function public.is_rider() to authenticated, service_role;
grant execute on function public.current_athlete_id() to authenticated, service_role;

-- policies ------------------------------------------------------------------

create policy "Riders read own account"
  on public.rider_accounts for select to authenticated
  using (user_id = (select auth.uid()));

create policy "Coach reads rider accounts"
  on public.rider_accounts for select to authenticated
  using ((select public.has_role('coach')));

-- Rider Access in Settings: every athlete with her login, if any. Coach only;
-- reads auth.users for the email and last sign-in, so security definer.

create function public.rider_access_overview()
returns table (
  athlete_id text,
  name text,
  active boolean,
  user_id uuid,
  email text,
  account_created_at timestamptz,
  last_sign_in_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select a.id, a.name, a.active, r.user_id, u.email::text, r.created_at, u.last_sign_in_at
    from public.athletes a
    left join public.rider_accounts r on r.athlete_id = a.id
    left join auth.users u on u.id = r.user_id
   where (select public.has_role('coach'))
   order by a.name, a.id;
$$;

comment on function public.rider_access_overview() is
  'Coach only: every athlete with her rider login, email and last sign-in.';

revoke execute on function public.rider_access_overview() from public, anon;
grant execute on function public.rider_access_overview() to authenticated, service_role;

-- has_active_consent ----------------------------------------------------------
-- Every policy that calls it also requires the medical role, but any signed-in
-- user could call it directly and learn whether a rider has consented. Riders
-- now sign in and see teammates' athlete ids, so it answers only medical staff
-- and server-side callers (no auth.uid(): the service role and postgres).

create or replace function public.has_active_consent(p_athlete_id text, p_scope public.consent_scope)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select ((select auth.uid()) is null or (select public.has_role('medical')))
     and exists (
       select 1 from public.consents
        where athlete_id = p_athlete_id
          and scope = p_scope
          and granted_at <= now()
          and withdrawn_at is null
     );
$$;
