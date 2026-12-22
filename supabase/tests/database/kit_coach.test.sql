-- Kit orders for the coach (TODO 15.2, KB §12): acceptance tests 13 to 15 of
-- docs/kit-orders-agent-guide.md (16, the export, is in kit-overview.test.ts).
begin;
truncate public.athletes, public.sync_runs, public.edit_history, public.kit_rounds, public.kit_products cascade;
delete from auth.users where email in ('coach@example.com', 'viewer@example.com', 'rider@example.com');
create extension if not exists pgtap with schema extensions;

select plan(34);

-- Fixtures (as postgres) ------------------------------------------------------

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-000000000001', 'coach@test.local'),
  ('00000000-0000-0000-0000-000000000002', 'analyst@test.local'),
  ('00000000-0000-0000-0000-000000000006', 'rider.one@test.local');
insert into public.staff (user_id, role) values
  ('00000000-0000-0000-0000-000000000001', 'coach'),
  ('00000000-0000-0000-0000-000000000002', 'analyst');
insert into public.athletes (id, name) select 'i' || n, 'Rider ' || n from generate_series(1, 14) n;
insert into public.rider_accounts (user_id, athlete_id) values ('00000000-0000-0000-0000-000000000006', 'i1');

insert into public.kit_rounds (id, name, closes_at)
values ('10000000-0000-0000-0000-000000000000', 'Test Round', now() + interval '1 day');
insert into public.kit_products (id, name, sizes, price_cents, team_kit, min_pieces, sort_order) values
  ('20000000-0000-0000-0000-000000000001', 'Reactive', '{S,M}', 4000, true, 5, 1),
  ('20000000-0000-0000-0000-000000000002', 'Helmet', '{S,M}', 9000, true, null, 2),
  ('20000000-0000-0000-0000-000000000003', 'Madison', '{S,M}', 8000, false, 5, 3),
  ('20000000-0000-0000-0000-000000000004', 'Cap', '{One size}', 2000, false, 10, 4);

create function public.test_as(p_user integer) returns void language sql as $$
  select set_config('request.jwt.claims', format(
    '{"sub": "00000000-0000-0000-0000-00000000000%s", "role": "authenticated"}', p_user), true);
$$;
-- The coach orders team kit for a participant, plus pieces of one extra product.
create function public.test_order(p_participant uuid, p_n integer default 1, p_quantity integer default 0)
returns uuid language sql as $$
  select order_id from public.save_kit_order(
    '[{"product_id": "20000000-0000-0000-0000-000000000001", "size": "S"},
      {"product_id": "20000000-0000-0000-0000-000000000002", "size": "M"}]',
    case when p_quantity = 0 then '[]' else jsonb_build_array(jsonb_build_object(
      'product_id', '20000000-0000-0000-0000-00000000000' || p_n, 'size', 'S', 'quantity', p_quantity)) end,
    p_participant);
$$;

-- Participants ----------------------------------------------------------------------

select public.test_as(1);
set local role authenticated;
select lives_ok($$insert into public.kit_participants (round_id, athlete_id)
  select '10000000-0000-0000-0000-000000000000', 'i' || n from generate_series(1, 13) n$$, 'coach: adds riders');
select lives_ok($$insert into public.kit_participants (id, round_id, person_name)
  values ('30000000-0000-0000-0000-000000000014', '10000000-0000-0000-0000-000000000000', 'No Login')$$,
  'coach: adds a person by name only');
select throws_ok($$insert into public.kit_participants (round_id, athlete_id, person_name)
  values ('10000000-0000-0000-0000-000000000000', 'i14', 'Both')$$, '23514', null, 'a participant is a rider or a name, not both');
select throws_ok($$insert into public.kit_participants (round_id, athlete_id)
  values ('10000000-0000-0000-0000-000000000000', 'i1')$$, '23505', null, 'a rider takes part once');

-- 13. An order for a person without a login.
select lives_ok($$select public.test_order('30000000-0000-0000-0000-000000000014')$$, '13: the coach enters it');
select results_eq($$select product_id, team_pieces, extra_pieces from public.v_kit_product_totals order by product_id$$,
  $$values ('20000000-0000-0000-0000-000000000001'::uuid, 1, 0), ('20000000-0000-0000-0000-000000000002', 1, 0)$$,
  '13: it counts in the pieces');
select is((select count(*)::int from public.v_kit_orders where participant_id = '30000000-0000-0000-0000-000000000014'), 1,
  '13: and in who has ordered');
select is((select short_by from public.v_kit_product_totals where product_id = '20000000-0000-0000-0000-000000000001'), 4,
  'minimum: short by 4 with one piece');

-- 14. Fourteen participants and three extra jerseys.
select lives_ok($$select public.test_order(id, 1, case athlete_id when 'i1' then 1 when 'i2' then 2 else 0 end)
  from public.kit_participants where athlete_id is not null$$, '14: everyone orders');
select results_eq($$select team_pieces, extra_pieces, pieces, short_by from public.v_kit_product_totals
  where product_id = '20000000-0000-0000-0000-000000000001'$$, $$values (14, 3, 17, 0)$$, '14: 17 pieces, OK');
select results_eq($$select pieces, short_by from public.v_kit_product_totals
  where product_id = '20000000-0000-0000-0000-000000000002'$$, $$values (14, null::integer)$$, 'minimum: none set');

-- 15. Three extra suits and a minimum of 5.
select lives_ok($$select public.test_order(id, 3, 3) from public.kit_participants where athlete_id = 'i3'$$, '15: three suits');
select is((select short_by from public.v_kit_product_totals where product_id = '20000000-0000-0000-0000-000000000003'), 2,
  '15: short by 2');
select is_empty($$select 1 from public.v_kit_product_totals where product_id = '20000000-0000-0000-0000-000000000004'$$,
  'minimum: a product nobody ordered is not listed');

-- Removing participants: only without an order.
select lives_ok($$delete from public.kit_participants where athlete_id = 'i1'$$, 'coach: removing a rider with an order runs');
select is((select count(*)::int from public.kit_participants), 14, 'coach: and removes nothing');
insert into public.kit_participants (round_id, athlete_id) values ('10000000-0000-0000-0000-000000000000', 'i14');
delete from public.kit_participants where athlete_id = 'i14';
select is((select count(*)::int from public.kit_participants), 14, 'coach: a rider without an order is removed');
select throws_ok($$update public.kit_participants set athlete_id = 'i14' where athlete_id = 'i1'$$, '42501', null,
  'coach: an order cannot be moved to another rider');

-- Products -----------------------------------------------------------------------------

select lives_ok($$insert into public.kit_products (name, sizes, price_cents) values ('New', '{S}', 100)$$, 'coach: adds a product');
update public.kit_products set price_cents = 4500, active = false where name = 'Reactive';
select is((select price_cents from public.kit_products where name = 'Reactive'), 4500, 'coach: edits a product');
select throws_ok($$delete from public.kit_products where name = 'New'$$, '42501', null, 'coach: products are not deleted');

-- The closing time ------------------------------------------------------------------------

select lives_ok($$select public.set_kit_closing_time('10000000-0000-0000-0000-000000000000', '2020-01-01 23:59')$$,
  'coach: moves the closing time');
select results_eq($$select closes_at, payment_due_on, status::text from public.v_kit_rounds$$,
  $$values (timestamptz '2020-01-02 00:00+01', date '2020-01-15', 'closed')$$, 'closing time: the round closes, payment moves along');
select lives_ok($$select public.set_kit_closing_time('10000000-0000-0000-0000-000000000000', '2100-07-01 23:59')$$, 'coach: a later time');
select results_eq($$select closes_at, status::text from public.v_kit_rounds$$,
  $$values (timestamptz '2100-07-02 00:00+02', 'open')$$, 'closing time: reopens the round, in summer time');
select throws_ok($$update public.kit_rounds set confirmed_at = now()$$, '42501', null, 'coach: no direct write to the round');

reset role;
update public.kit_rounds set confirmed_at = now(), ordered_at = now();
set local role authenticated;
select throws_ok($$select public.set_kit_closing_time('10000000-0000-0000-0000-000000000000', '2100-08-01 23:59')$$, 'P0001', null,
  'closing time: not after confirming');
select throws_ok($$insert into public.kit_participants (round_id, athlete_id)
  values ('10000000-0000-0000-0000-000000000000', 'i14')$$, '42501', null, 'participants: none added once ordered');

-- Nobody else ---------------------------------------------------------------------------------

select public.test_as(2);
select throws_ok($$select public.set_kit_closing_time('10000000-0000-0000-0000-000000000000', now()::timestamp)$$, '42501', null,
  'analyst: cannot move the closing time');
select throws_ok($$insert into public.kit_products (name, sizes, price_cents) values ('X', '{S}', 1)$$, '42501', null, 'analyst: no products');
select is_empty('select 1 from public.v_kit_product_totals', 'analyst: no pieces');
select public.test_as(6);
select throws_ok($$select public.set_kit_closing_time('10000000-0000-0000-0000-000000000000', now()::timestamp)$$, '42501', null,
  'rider: cannot move the closing time');
select throws_ok($$insert into public.kit_products (name, sizes, price_cents) values ('X', '{S}', 1)$$, '42501', null, 'rider: no products');
select is((select max(pieces) from public.v_kit_product_totals), 2, 'rider: counts only her own pieces');
reset role;

select * from finish();
rollback;
