-- Kit orders (TODO 15.1, KB §5, §11, §12): one round of kit orders with its
-- products, participants and orders. Riders read the products and their own
-- order and save through save_kit_order(), which sets every price itself; the
-- coach reads and manages everything; no other staff role reads any of it.
--
-- Prices, bank details and participants are data on the live database only:
-- the repo is public.

create type public.kit_round_status as enum ('open', 'closed', 'confirmed', 'ordered');
create type public.kit_payment_status as enum
  ('nothing_to_pay', 'not_final', 'to_pay', 'overdue', 'paid');

-- Round -----------------------------------------------------------------------------

create table public.kit_rounds (
  id uuid primary key default gen_random_uuid(),
  name text not null unique check (char_length(btrim(name)) between 1 and 100),
  -- The first moment orders are closed: midnight after the last order day.
  closes_at timestamptz not null,
  -- Days to pay, counted from the last order day (Leipzig).
  payment_days integer not null default 14 check (payment_days between 0 and 365),
  payment_due_on date not null generated always as (
    ((closes_at at time zone 'Europe/Berlin') - interval '1 second')::date + payment_days
  ) stored,
  confirmed_at timestamptz,
  ordered_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint kit_rounds_ordered_after_confirmed check (ordered_at is null or confirmed_at is not null)
);

comment on table public.kit_rounds is
  'A round of kit orders. Its status is worked out from closes_at, confirmed_at and ordered_at.';

create trigger kit_rounds_set_updated_at
  before update on public.kit_rounds
  for each row execute function public.set_updated_at();

-- Open until the closing time passes, with no scheduled job: every reader and
-- every write works the status out from the server clock.
create function public.kit_round_status_at(
  p_closes_at timestamptz, p_confirmed_at timestamptz, p_ordered_at timestamptz, p_now timestamptz
)
returns public.kit_round_status
language sql
immutable
set search_path = ''
as $$
  select case
    when p_ordered_at is not null then 'ordered'
    when p_confirmed_at is not null then 'confirmed'
    when p_now >= p_closes_at then 'closed'
    else 'open'
  end::public.kit_round_status;
$$;

create view public.v_kit_rounds with (security_invoker = true) as
  select id, name, closes_at, payment_days, payment_due_on, created_at,
         public.kit_round_status_at(closes_at, confirmed_at, ordered_at, now()) as status
    from public.kit_rounds;

-- The round the app shows: the newest one.
create function public.current_kit_round_id()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select id from public.kit_rounds order by created_at desc, id limit 1;
$$;

-- Account holder and IBAN, apart from the round because riders read the round.
create table public.kit_payment_details (
  round_id uuid primary key references public.kit_rounds (id) on delete cascade,
  account_holder text not null check (char_length(btrim(account_holder)) between 1 and 100),
  iban text not null check (iban ~ '^[A-Z]{2}[0-9]{2}[A-Z0-9]{11,30}$'),
  updated_at timestamptz not null default now()
);

create trigger kit_payment_details_set_updated_at
  before update on public.kit_payment_details
  for each row execute function public.set_updated_at();

-- Products --------------------------------------------------------------------------

create table public.kit_products (
  id uuid primary key default gen_random_uuid(),
  name text not null unique check (char_length(btrim(name)) between 1 and 100),
  description text check (char_length(description) <= 500),
  sizes text[] not null check (cardinality(sizes) between 1 and 30 and array_position(sizes, '') is null
                               and array_position(sizes, null) is null),
  -- What the rider pays per piece, in whole cents. Supplier prices are never stored.
  price_cents integer not null check (price_cents between 0 and 1000000),
  min_pieces integer check (min_pieces > 0),
  product_url text check (product_url ~* '^https?://' and char_length(product_url) <= 500),
  leg_length_allowed boolean not null default false,
  team_kit boolean not null default false,
  active boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger kit_products_set_updated_at
  before update on public.kit_products
  for each row execute function public.set_updated_at();

-- Participants ----------------------------------------------------------------------

create table public.kit_participants (
  id uuid primary key default gen_random_uuid(),
  round_id uuid not null references public.kit_rounds (id) on delete cascade,
  athlete_id text references public.athletes (id) on delete cascade,
  -- Someone without an athlete record; the coach enters the order.
  person_name text check (char_length(btrim(person_name)) between 1 and 100),
  created_at timestamptz not null default now(),
  constraint kit_participants_rider_or_name check ((athlete_id is null) <> (person_name is null)),
  unique (round_id, athlete_id),
  unique (round_id, person_name)
);

create index kit_participants_athlete_idx on public.kit_participants (athlete_id);

-- Orders ----------------------------------------------------------------------------

create table public.kit_orders (
  id uuid primary key default gen_random_uuid(),
  participant_id uuid not null unique references public.kit_participants (id) on delete cascade,
  saved_at timestamptz not null default now(),
  paid_at timestamptz,
  paid_by uuid references auth.users (id) on delete set null
);

create table public.kit_order_lines (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.kit_orders (id) on delete cascade,
  product_id uuid not null references public.kit_products (id),
  -- True for the free team kit piece, false for extra kit.
  team_kit boolean not null,
  size text not null,
  leg_cm integer not null default 0 check (leg_cm in (0, 2, 4, 6)),
  quantity integer not null check (quantity between 1 and 10),
  -- The price when the order was saved; a later price change leaves it alone.
  unit_price_cents integer not null check (unit_price_cents >= 0),
  constraint kit_order_lines_team_kit_free check (not team_kit or (quantity = 1 and unit_price_cents = 0)),
  unique (order_id, product_id, team_kit, size, leg_cm)
);

create unique index kit_order_lines_one_team_piece on public.kit_order_lines (order_id, product_id)
  where team_kit;
create index kit_order_lines_product_idx on public.kit_order_lines (product_id);

-- Amount due and payment status -------------------------------------------------------

create function public.kit_amount_due_cents(p_order_id uuid)
returns integer
language sql
stable
set search_path = ''
as $$
  select coalesce(sum(quantity * unit_price_cents), 0)::integer
    from public.kit_order_lines
   where order_id = p_order_id and not team_kit;
$$;

create function public.kit_payment_status_on(
  p_amount_cents integer, p_status public.kit_round_status, p_paid boolean, p_due_on date, p_today date
)
returns public.kit_payment_status
language sql
immutable
set search_path = ''
as $$
  select case
    when p_amount_cents = 0 then 'nothing_to_pay'
    when p_status in ('open', 'closed') then 'not_final'
    when p_paid then 'paid'
    when p_today > p_due_on then 'overdue'
    else 'to_pay'
  end::public.kit_payment_status;
$$;

create view public.v_kit_orders with (security_invoker = true) as
  select o.id, o.participant_id, p.round_id, o.saved_at, o.paid_at, a.amount_due_cents,
         public.kit_payment_status_on(
           a.amount_due_cents, r.status, o.paid_at is not null, r.payment_due_on,
           (now() at time zone 'Europe/Berlin')::date
         ) as payment_status
    from public.kit_orders o
    join public.kit_participants p on p.id = o.participant_id
    join public.v_kit_rounds r on r.id = p.round_id
   cross join lateral (select public.kit_amount_due_cents(o.id) as amount_due_cents) a;

-- Access ------------------------------------------------------------------------------

alter table public.kit_rounds enable row level security;
alter table public.kit_payment_details enable row level security;
alter table public.kit_products enable row level security;
alter table public.kit_participants enable row level security;
alter table public.kit_orders enable row level security;
alter table public.kit_order_lines enable row level security;

revoke all on public.kit_rounds, public.kit_payment_details, public.kit_products,
  public.kit_participants, public.kit_orders, public.kit_order_lines,
  public.v_kit_rounds, public.v_kit_orders from anon;
-- Rounds, orders and lines change only through functions.
revoke insert, update, delete, truncate on public.kit_rounds, public.kit_orders, public.kit_order_lines,
  public.v_kit_rounds, public.v_kit_orders from authenticated;

create policy "Coach reads kit rounds"
  on public.kit_rounds for select to authenticated
  using ((select public.has_role('coach')));
create policy "Riders read kit rounds"
  on public.kit_rounds for select to authenticated
  using ((select public.is_rider()));

create policy "Coach reads kit payment details"
  on public.kit_payment_details for select to authenticated
  using ((select public.has_role('coach')));

create policy "Coach reads kit participants"
  on public.kit_participants for select to authenticated
  using ((select public.has_role('coach')));
create policy "Riders read their own kit participation"
  on public.kit_participants for select to authenticated
  using (athlete_id = (select public.current_athlete_id()));

create policy "Coach reads kit orders"
  on public.kit_orders for select to authenticated
  using ((select public.has_role('coach')));
create policy "Riders read their own kit order"
  on public.kit_orders for select to authenticated
  using (exists (
    select 1 from public.kit_participants p
     where p.id = participant_id and p.athlete_id = (select public.current_athlete_id())
  ));

create policy "Coach reads kit order lines"
  on public.kit_order_lines for select to authenticated
  using ((select public.has_role('coach')));
create policy "Riders read their own kit order lines"
  on public.kit_order_lines for select to authenticated
  using (exists (
    select 1 from public.kit_orders o join public.kit_participants p on p.id = o.participant_id
     where o.id = order_id and p.athlete_id = (select public.current_athlete_id())
  ));

create policy "Coach reads kit products"
  on public.kit_products for select to authenticated
  using ((select public.has_role('coach')));
-- Active products, and inactive ones her own order already contains.
create policy "Riders read active kit products and their own"
  on public.kit_products for select to authenticated
  using (
    (select public.is_rider())
    and (active or exists (
      select 1 from public.kit_order_lines l
        join public.kit_orders o on o.id = l.order_id
        join public.kit_participants p on p.id = o.participant_id
       where l.product_id = kit_products.id and p.athlete_id = (select public.current_athlete_id())
    ))
  );

-- Saving an order -----------------------------------------------------------------------
-- Replaces the whole order or changes nothing. A rider saves her own while the
-- round is open; the coach saves anyone's until the kit is ordered. p_team is
-- [{product_id, size, leg_cm}], p_extra is [{product_id, size, leg_cm, quantity}];
-- a price in either is ignored. Messages are shown to the user as they are.

create function public.kit_closed_message(p_closes_at timestamptz)
returns text
language sql
stable
set search_path = ''
as $$
  select 'Orders closed on '
    || to_char((p_closes_at at time zone 'Europe/Berlin') - interval '1 second', 'FMDD FMMonth YYYY')
    || '. Ask the coach if something is wrong.';
$$;

create function public.save_kit_order(
  p_team jsonb, p_extra jsonb default '[]'::jsonb, p_participant_id uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_coach boolean := public.has_role('coach');
  v_athlete text := public.current_athlete_id();
  v_participant public.kit_participants;
  v_round public.kit_rounds;
  v_status public.kit_round_status;
  v_order uuid;
  v_had_team uuid[];
  v_had_extra jsonb;
  v_required integer;
  v_missing text;
  v_product public.kit_products;
  v_line record;
begin
  if not v_coach and v_athlete is null then
    raise exception 'Only riders and the coach can order kit.' using errcode = '42501';
  end if;

  select * into v_participant from public.kit_participants p
   where case when p_participant_id is null
           then p.round_id = public.current_kit_round_id() and p.athlete_id = v_athlete
           else p.id = p_participant_id end;
  if not v_coach and p_participant_id is not null
     and v_participant.athlete_id is distinct from v_athlete then
    raise exception 'You can only save your own kit order.' using errcode = '42501';
  end if;
  if v_participant.id is null then
    raise exception 'You are not part of this kit order. Ask the coach.' using errcode = '42501';
  end if;

  -- Holds the round still, so confirming or closing it cannot cross a save.
  select * into v_round from public.kit_rounds where id = v_participant.round_id for share;
  v_status := public.kit_round_status_at(
    v_round.closes_at, v_round.confirmed_at, v_round.ordered_at, clock_timestamp());
  if v_status = 'ordered' and v_coach then
    raise exception 'The kit has been ordered. Orders can no longer change.' using errcode = 'P0001';
  end if;
  if v_status <> 'open' and not v_coach then
    raise exception '%', public.kit_closed_message(v_round.closes_at) using errcode = 'P0001';
  end if;

  -- Creates the order or locks it: two saves at once run one after the other.
  insert into public.kit_orders as o (participant_id) values (v_participant.id)
  on conflict (participant_id) do update set saved_at = now()
  returning o.id into v_order;

  -- What the order held before: inactive products stay, but cannot be added.
  select coalesce(array_agg(product_id), '{}') into v_had_team
    from public.kit_order_lines where order_id = v_order and team_kit;
  select coalesce(jsonb_object_agg(product_id, pieces), '{}') into v_had_extra
    from (select product_id, sum(quantity) as pieces from public.kit_order_lines
           where order_id = v_order and not team_kit group by product_id) x;

  -- Team kit: one piece of every item.
  select count(*),
         string_agg(p.name, ', ' order by p.sort_order, p.name) filter (where not exists (
           select 1 from jsonb_to_recordset(p_team) as t (product_id uuid, size text)
            where t.product_id = p.id and btrim(coalesce(t.size, '')) <> ''))
    into v_required, v_missing
    from public.kit_products p
   where p.team_kit and (p.active or p.id = any (v_had_team));
  if v_required = 0 then
    raise exception 'The kit list is not ready yet. Try again later.' using errcode = 'P0001';
  end if;
  if v_missing is not null then
    raise exception 'Choose a size for every team kit item. Missing: %.', v_missing using errcode = 'P0001';
  end if;

  delete from public.kit_order_lines where order_id = v_order;

  for v_line in
    select true as team, t.product_id, t.size, coalesce(t.leg_cm, 0) as leg_cm,
           coalesce(t.quantity, 1)::bigint as pieces, coalesce(t.quantity, 1) as fewest,
           count(*) over (partition by t.product_id) as team_pieces, 0::numeric as product_pieces
      from jsonb_to_recordset(p_team) as t (product_id uuid, size text, leg_cm integer, quantity integer)
    union all
    -- The same product, size and leg length twice is one line.
    select false, e.product_id, e.size, coalesce(e.leg_cm, 0), sum(coalesce(e.quantity, 0)),
           min(coalesce(e.quantity, 0)), 0, sum(sum(coalesce(e.quantity, 0))) over (partition by e.product_id)
      from jsonb_to_recordset(coalesce(p_extra, '[]'))
        as e (product_id uuid, size text, leg_cm integer, quantity integer)
     group by e.product_id, e.size, coalesce(e.leg_cm, 0)
  loop
    select * into v_product from public.kit_products where id = v_line.product_id;
    if v_product.id is null then
      raise exception 'This product is not in the kit list.' using errcode = 'P0001';
    end if;
    if v_line.team then
      if not v_product.team_kit then
        raise exception '% is not a team kit item.', v_product.name using errcode = 'P0001';
      end if;
      if v_line.team_pieces > 1 or v_line.pieces <> 1 then
        raise exception 'Team kit is one piece of each item. Order more % as extra kit.', v_product.name
          using errcode = 'P0001';
      end if;
      if not v_product.active and not (v_product.id = any (v_had_team)) then
        raise exception '% is no longer available.', v_product.name using errcode = 'P0001';
      end if;
    else
      if v_line.fewest < 1 or v_line.pieces > 10 then
        raise exception 'Order 1 to 10 pieces of % per size.', v_product.name using errcode = 'P0001';
      end if;
      if not v_product.active
         and v_line.product_pieces > coalesce((v_had_extra ->> v_product.id::text)::integer, 0) then
        raise exception '% is no longer available.', v_product.name using errcode = 'P0001';
      end if;
    end if;
    if v_line.size is null or not (v_line.size = any (v_product.sizes)) then
      raise exception 'Choose a size for % from the list.', v_product.name using errcode = 'P0001';
    end if;
    if v_line.leg_cm <> 0 and not v_product.leg_length_allowed then
      raise exception '% has no leg length to choose.', v_product.name using errcode = 'P0001';
    end if;
    if v_line.leg_cm not in (0, 2, 4, 6) then
      raise exception 'Choose standard, +2, +4 or +6 cm as the leg length.' using errcode = 'P0001';
    end if;

    insert into public.kit_order_lines
      (order_id, product_id, team_kit, size, leg_cm, quantity, unit_price_cents)
    values (v_order, v_product.id, v_line.team, v_line.size, v_line.leg_cm, v_line.pieces,
            case when v_line.team then 0 else v_product.price_cents end);
  end loop;

  return v_order;
end;
$$;

comment on function public.save_kit_order(jsonb, jsonb, uuid) is
  'Saves a whole kit order: a rider her own while the round is open, the coach anyone''s until ordered.';

revoke execute on function
  public.kit_round_status_at(timestamptz, timestamptz, timestamptz, timestamptz),
  public.kit_payment_status_on(integer, public.kit_round_status, boolean, date, date),
  public.kit_amount_due_cents(uuid), public.current_kit_round_id(),
  public.kit_closed_message(timestamptz), public.save_kit_order(jsonb, jsonb, uuid)
  from public, anon;
grant execute on function
  public.kit_round_status_at(timestamptz, timestamptz, timestamptz, timestamptz),
  public.kit_payment_status_on(integer, public.kit_round_status, boolean, date, date),
  public.kit_amount_due_cents(uuid), public.save_kit_order(jsonb, jsonb, uuid)
  to authenticated, service_role;
revoke execute on function public.current_kit_round_id(), public.kit_closed_message(timestamptz)
  from authenticated;

-- The first round: orders until 29 December 2026, 23:59 in Leipzig.
insert into public.kit_rounds (name, closes_at)
values ('Kit 2027', timestamp '2026-12-30 00:00' at time zone 'Europe/Berlin');
