-- Kit orders: confirm and pay (TODO 15.3, KB §12). The coach decides what
-- happens to products below their minimum, confirms the round, marks orders
-- paid and marks the round as ordered. Riders then see what they owe and how
-- to pay it.

-- Schema ------------------------------------------------------------------------------

create type public.kit_minimum_choice as enum ('order_anyway', 'cancel_extra');

create table public.kit_minimum_choices (
  round_id uuid not null references public.kit_rounds (id) on delete cascade,
  product_id uuid not null references public.kit_products (id) on delete cascade,
  choice public.kit_minimum_choice not null,
  chosen_at timestamptz not null default now(),
  primary key (round_id, product_id)
);

comment on table public.kit_minimum_choices is
  'What the coach decided for a product below its minimum, once the round has closed.';

alter table public.kit_minimum_choices enable row level security;
revoke all on public.kit_minimum_choices from anon;
revoke insert, update, delete, truncate on public.kit_minimum_choices from authenticated;
create policy "Coach reads kit minimum choices"
  on public.kit_minimum_choices for select to authenticated
  using ((select public.has_role('coach')));

-- Cancelled extra pieces stay on the order, visible to the rider, but cost nothing.
alter table public.kit_order_lines
  add column cancelled boolean not null default false,
  add constraint kit_order_lines_team_kit_stays check (not (team_kit and cancelled));

-- What was due when the order was marked paid, to notice a later correction.
alter table public.kit_orders
  add column paid_amount_cents integer,
  add constraint kit_orders_paid_amount check ((paid_at is null) = (paid_amount_cents is null));

-- Goes before the name in the payment reference.
alter table public.kit_rounds
  add column payment_code text not null default 'KIT27' check (payment_code ~ '^[A-Z0-9]{1,20}$');

create or replace view public.v_kit_rounds with (security_invoker = true) as
  select id, name, closes_at, payment_days, payment_due_on, created_at,
         public.kit_round_status_at(closes_at, confirmed_at, ordered_at, now()) as status,
         payment_code
    from public.kit_rounds;

create or replace function public.kit_amount_due_cents(p_order_id uuid)
returns integer
language sql
stable
set search_path = ''
as $$
  select coalesce(sum(quantity * unit_price_cents), 0)::integer
    from public.kit_order_lines
   where order_id = p_order_id and not team_kit and not cancelled;
$$;

-- pieces and short_by still count cancelled pieces: they are why it is short.
create or replace view public.v_kit_product_totals with (security_invoker = true) as
  select t.round_id, t.product_id, t.team_pieces, t.extra_pieces,
         t.team_pieces + t.extra_pieces as pieces,
         case when p.min_pieces is not null
           then greatest(p.min_pieces - t.team_pieces - t.extra_pieces, 0) end as short_by,
         t.cancelled_pieces, c.choice
    from (
      select pa.round_id, l.product_id,
             coalesce(sum(l.quantity) filter (where l.team_kit), 0)::integer as team_pieces,
             coalesce(sum(l.quantity) filter (where not l.team_kit), 0)::integer as extra_pieces,
             coalesce(sum(l.quantity) filter (where l.cancelled), 0)::integer as cancelled_pieces
        from public.kit_order_lines l
        join public.kit_orders o on o.id = l.order_id
        join public.kit_participants pa on pa.id = o.participant_id
       group by pa.round_id, l.product_id
    ) t
    join public.kit_products p on p.id = t.product_id
    left join public.kit_minimum_choices c on c.round_id = t.round_id and c.product_id = t.product_id;

-- Internal helpers -----------------------------------------------------------------------

-- Locks the round for a change by the coach and returns its status.
create function public.kit_coach_round(p_round_id uuid)
returns public.kit_round_status
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_round public.kit_rounds;
begin
  if not public.has_role('coach') then
    raise exception 'Only the coach can do this.' using errcode = '42501';
  end if;
  select * into v_round from public.kit_rounds where id = p_round_id for update;
  if v_round.id is null then
    raise exception 'This kit round does not exist.' using errcode = 'P0001';
  end if;
  return public.kit_round_status_at(
    v_round.closes_at, v_round.confirmed_at, v_round.ordered_at, clock_timestamp());
end;
$$;

-- Makes the lines match the choices.
create function public.sync_kit_cancellations(p_round_id uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.kit_order_lines l
     set cancelled = not l.cancelled
    from public.kit_orders o join public.kit_participants p on p.id = o.participant_id
   where o.id = l.order_id and p.round_id = p_round_id and not l.team_kit
     and l.cancelled <> exists (
       select 1 from public.kit_minimum_choices c
        where c.round_id = p_round_id and c.product_id = l.product_id and c.choice = 'cancel_extra');
$$;

-- A choice belongs to a product that is short. When a correction or a new
-- minimum ends that before the round is confirmed, the choice goes, and its
-- cancelled pieces count again.
create function public.drop_settled_kit_choices(p_round_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (select 1 from public.kit_rounds where id = p_round_id and confirmed_at is null) then
    delete from public.kit_minimum_choices c
     where c.round_id = p_round_id and not exists (
       select 1 from public.v_kit_product_totals t
        where t.round_id = c.round_id and t.product_id = c.product_id and t.short_by > 0);
  end if;
  perform public.sync_kit_cancellations(p_round_id);
end;
$$;

create function public.kit_minimum_changed()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.drop_settled_kit_choices(c.round_id)
     from public.kit_minimum_choices c where c.product_id = new.id;
  return null;
end;
$$;

create trigger kit_products_minimum_changed
  after update of min_pieces on public.kit_products
  for each row when (old.min_pieces is distinct from new.min_pieces)
  execute function public.kit_minimum_changed();

-- Saving an order --------------------------------------------------------------------------
-- The checks and prices of 15.1 stay as they are; this adds what follows from
-- them: pieces of a cancelled product stay cancelled, and a correction that
-- changes the amount of a paid order clears the paid mark.

alter function public.save_kit_order(jsonb, jsonb, uuid) rename to write_kit_order;
revoke execute on function public.write_kit_order(jsonb, jsonb, uuid) from public, anon, authenticated;

create function public.save_kit_order(
  p_team jsonb, p_extra jsonb default '[]'::jsonb, p_participant_id uuid default null
)
returns table (order_id uuid, paid_mark_cleared boolean)
language plpgsql
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_order uuid := public.write_kit_order(p_team, p_extra, p_participant_id);
  v_cleared boolean;
begin
  perform public.drop_settled_kit_choices(p.round_id)
     from public.kit_orders o join public.kit_participants p on p.id = o.participant_id
    where o.id = v_order;
  update public.kit_orders
     set paid_at = null, paid_by = null, paid_amount_cents = null
   where id = v_order and paid_amount_cents <> public.kit_amount_due_cents(v_order);
  v_cleared := found;
  return query select v_order, v_cleared;
end;
$$;

comment on function public.save_kit_order(jsonb, jsonb, uuid) is
  'Saves a whole kit order: a rider her own while the round is open, the coach anyone''s until ordered.';

-- The coach's steps ---------------------------------------------------------------------------

create or replace function public.set_kit_closing_time(p_round_id uuid, p_last_minute timestamp)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_status public.kit_round_status := public.kit_coach_round(p_round_id);
  v_closes_at timestamptz :=
    (date_trunc('minute', p_last_minute) + interval '1 minute') at time zone 'Europe/Berlin';
begin
  if v_closes_at is null then
    raise exception 'Choose a date and time.' using errcode = 'P0001';
  end if;
  if v_status in ('confirmed', 'ordered') then
    raise exception 'The round is confirmed. The closing time can no longer change.' using errcode = 'P0001';
  end if;
  update public.kit_rounds set closes_at = v_closes_at where id = p_round_id;
  -- Reopened: new orders change the numbers, so the coach decides again after closing.
  if v_closes_at > clock_timestamp() then
    delete from public.kit_minimum_choices where round_id = p_round_id;
    perform public.sync_kit_cancellations(p_round_id);
  end if;
end;
$$;

create function public.choose_kit_minimum(
  p_round_id uuid, p_product_id uuid, p_choice public.kit_minimum_choice
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if public.kit_coach_round(p_round_id) <> 'closed' then
    raise exception 'You can decide this between closing and confirming the round.' using errcode = 'P0001';
  end if;
  if not exists (select 1 from public.v_kit_product_totals
                  where round_id = p_round_id and product_id = p_product_id and short_by > 0) then
    raise exception 'This product is not below its minimum.' using errcode = 'P0001';
  end if;
  insert into public.kit_minimum_choices (round_id, product_id, choice)
  values (p_round_id, p_product_id, p_choice)
  on conflict (round_id, product_id) do update set choice = excluded.choice, chosen_at = now();
  perform public.sync_kit_cancellations(p_round_id);
end;
$$;

create function public.confirm_kit_round(p_round_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_status public.kit_round_status := public.kit_coach_round(p_round_id);
  v_undecided text;
begin
  if v_status = 'open' then
    raise exception 'Orders are still open. Confirm the round after they close.' using errcode = 'P0001';
  end if;
  if v_status <> 'closed' then
    raise exception 'The round is already confirmed.' using errcode = 'P0001';
  end if;
  select string_agg(p.name, ', ' order by p.sort_order, p.name) into v_undecided
    from public.v_kit_product_totals t join public.kit_products p on p.id = t.product_id
   where t.round_id = p_round_id and t.short_by > 0 and t.choice is null;
  if v_undecided is not null then
    raise exception 'Choose Order Anyway or Cancel Extra Pieces first for: %.', v_undecided using errcode = 'P0001';
  end if;
  if exists (select 1 from public.v_kit_orders where round_id = p_round_id and amount_due_cents > 0)
     and not exists (select 1 from public.kit_payment_details where round_id = p_round_id) then
    raise exception 'Enter the account holder and IBAN first: someone has an amount due.' using errcode = 'P0001';
  end if;
  update public.kit_rounds set confirmed_at = now() where id = p_round_id;
end;
$$;

create function public.mark_kit_round_ordered(p_round_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if public.kit_coach_round(p_round_id) <> 'confirmed' then
    raise exception 'Only a confirmed round can be marked as ordered.' using errcode = 'P0001';
  end if;
  update public.kit_rounds set ordered_at = now() where id = p_round_id;
end;
$$;

create function public.set_kit_order_paid(p_order_id uuid, p_paid boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_round uuid;
  v_amount integer;
begin
  select p.round_id into v_round
    from public.kit_orders o join public.kit_participants p on p.id = o.participant_id
   where o.id = p_order_id;
  if public.kit_coach_round(v_round) not in ('confirmed', 'ordered') then
    raise exception 'Payments start once the round is confirmed.' using errcode = 'P0001';
  end if;
  -- After the round is locked, so a correction cannot slip in between.
  v_amount := public.kit_amount_due_cents(p_order_id);
  if p_paid and v_amount = 0 then
    raise exception 'There is nothing to pay on this order.' using errcode = 'P0001';
  end if;
  update public.kit_orders
     set paid_at = case when p_paid then now() end,
         paid_by = case when p_paid then auth.uid() end,
         paid_amount_cents = case when p_paid then v_amount end
   where id = p_order_id and (paid_at is not null) <> p_paid;
end;
$$;

-- Payment details ------------------------------------------------------------------------------

revoke delete, truncate on public.kit_payment_details from authenticated;

create policy "Coach adds kit payment details"
  on public.kit_payment_details for insert to authenticated
  with check (public.kit_participants_open(round_id));
create policy "Coach updates kit payment details"
  on public.kit_payment_details for update to authenticated
  using (public.kit_participants_open(round_id))
  with check (public.kit_participants_open(round_id));

-- True for a rider with an amount due in a confirmed round.
create function public.kit_rider_owes(p_round_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.kit_rounds r
      join public.kit_participants p on p.round_id = r.id
      join public.kit_orders o on o.participant_id = p.id
     where r.id = p_round_id and r.confirmed_at is not null
       and p.athlete_id = public.current_athlete_id()
       and public.kit_amount_due_cents(o.id) > 0
  );
$$;

create policy "Riders who owe read kit payment details"
  on public.kit_payment_details for select to authenticated
  using (public.kit_rider_owes(round_id));

-- Grants ------------------------------------------------------------------------------------------

revoke execute on function
  public.kit_coach_round(uuid), public.sync_kit_cancellations(uuid),
  public.drop_settled_kit_choices(uuid), public.kit_minimum_changed()
  from public, anon, authenticated;
revoke execute on function
  public.save_kit_order(jsonb, jsonb, uuid), public.set_kit_closing_time(uuid, timestamp),
  public.choose_kit_minimum(uuid, uuid, public.kit_minimum_choice), public.confirm_kit_round(uuid),
  public.mark_kit_round_ordered(uuid), public.set_kit_order_paid(uuid, boolean), public.kit_rider_owes(uuid)
  from public, anon;
grant execute on function
  public.save_kit_order(jsonb, jsonb, uuid), public.set_kit_closing_time(uuid, timestamp),
  public.choose_kit_minimum(uuid, uuid, public.kit_minimum_choice), public.confirm_kit_round(uuid),
  public.mark_kit_round_ordered(uuid), public.set_kit_order_paid(uuid, boolean), public.kit_rider_owes(uuid)
  to authenticated, service_role;
