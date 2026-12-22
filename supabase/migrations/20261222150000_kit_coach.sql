-- Kit orders for the coach (TODO 15.2, KB §12): managing products and
-- participants, moving the closing time, and pieces per product against the
-- minimum. Orders are entered with save_kit_order() (15.1).

-- Products: added and edited, never deleted (orders point at them); a product
-- is taken off the list by making it inactive.

revoke delete, truncate on public.kit_products from authenticated;

create policy "Coach adds kit products"
  on public.kit_products for insert to authenticated
  with check ((select public.has_role('coach')));
create policy "Coach updates kit products"
  on public.kit_products for update to authenticated
  using ((select public.has_role('coach')))
  with check ((select public.has_role('coach')));

-- Participants: added until the kit is ordered, removed only without an order,
-- so no saved order can disappear by accident.

revoke update, truncate on public.kit_participants from authenticated;

-- Security definer: the policies on participants and orders would otherwise
-- call each other. Both answer the coach only.
create function public.kit_participants_open(p_round_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.has_role('coach')
     and exists (select 1 from public.kit_rounds where id = p_round_id and ordered_at is null);
$$;

create function public.kit_participant_removable(p_participant_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.has_role('coach') and exists (
    select 1 from public.kit_participants p join public.kit_rounds r on r.id = p.round_id
     where p.id = p_participant_id and r.ordered_at is null
       and not exists (select 1 from public.kit_orders o where o.participant_id = p.id)
  );
$$;

revoke execute on function public.kit_participants_open(uuid), public.kit_participant_removable(uuid)
  from public, anon;
grant execute on function public.kit_participants_open(uuid), public.kit_participant_removable(uuid)
  to authenticated, service_role;

create policy "Coach adds kit participants"
  on public.kit_participants for insert to authenticated
  with check (public.kit_participants_open(round_id));
create policy "Coach removes kit participants without an order"
  on public.kit_participants for delete to authenticated
  using (public.kit_participant_removable(id));

-- Pieces per product that somebody ordered, over all participants, sizes and
-- leg lengths. short_by is null without a minimum and 0 when it is reached.

create view public.v_kit_product_totals with (security_invoker = true) as
  select t.round_id, t.product_id, t.team_pieces, t.extra_pieces,
         t.team_pieces + t.extra_pieces as pieces,
         case when p.min_pieces is not null
           then greatest(p.min_pieces - t.team_pieces - t.extra_pieces, 0) end as short_by
    from (
      select pa.round_id, l.product_id,
             coalesce(sum(l.quantity) filter (where l.team_kit), 0)::integer as team_pieces,
             coalesce(sum(l.quantity) filter (where not l.team_kit), 0)::integer as extra_pieces
        from public.kit_order_lines l
        join public.kit_orders o on o.id = l.order_id
        join public.kit_participants pa on pa.id = o.participant_id
       group by pa.round_id, l.product_id
    ) t
    join public.kit_products p on p.id = t.product_id;

revoke all on public.v_kit_product_totals from anon;
revoke insert, update, delete, truncate on public.v_kit_product_totals from authenticated;

-- The closing time, given as the last minute to order in Leipzig. A later time
-- reopens a closed round; an earlier one can close it.

create function public.set_kit_closing_time(p_round_id uuid, p_last_minute timestamp)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_round public.kit_rounds;
begin
  if not public.has_role('coach') then
    raise exception 'Only the coach can move the closing time.' using errcode = '42501';
  end if;
  select * into v_round from public.kit_rounds where id = p_round_id for update;
  if v_round.id is null or p_last_minute is null then
    raise exception 'Choose a date and time.' using errcode = 'P0001';
  end if;
  if v_round.confirmed_at is not null then
    raise exception 'The round is confirmed. The closing time can no longer change.' using errcode = 'P0001';
  end if;
  update public.kit_rounds
     set closes_at = (date_trunc('minute', p_last_minute) + interval '1 minute') at time zone 'Europe/Berlin'
   where id = p_round_id;
end;
$$;

comment on function public.set_kit_closing_time(uuid, timestamp) is
  'Coach only: the last minute to order, in Leipzig time, while the round is open or closed.';

revoke execute on function public.set_kit_closing_time(uuid, timestamp) from public, anon;
grant execute on function public.set_kit_closing_time(uuid, timestamp) to authenticated, service_role;
