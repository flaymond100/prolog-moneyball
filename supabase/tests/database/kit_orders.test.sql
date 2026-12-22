-- Kit orders (TODO 15.1, KB §5, §12): acceptance tests 1 to 12 of
-- docs/kit-orders-agent-guide.md. Prices are invented: A €40.00, B €25.50.
begin;
truncate public.athletes, public.sync_runs, public.edit_history, public.kit_rounds, public.kit_products cascade;
delete from auth.users where email in ('coach@example.com', 'viewer@example.com', 'rider@example.com');
create extension if not exists pgtap with schema extensions;

select plan(66);

-- Fixtures (as postgres) ------------------------------------------------------

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-000000000001', 'coach@test.local'),
  ('00000000-0000-0000-0000-000000000002', 'analyst@test.local'),
  ('00000000-0000-0000-0000-000000000003', 'medical@test.local'),
  ('00000000-0000-0000-0000-000000000004', 'viewer@test.local'),
  ('00000000-0000-0000-0000-000000000006', 'rider.one@test.local'),
  ('00000000-0000-0000-0000-000000000007', 'rider.two@test.local'),
  ('00000000-0000-0000-0000-000000000008', 'rider.out@test.local');
insert into public.staff (user_id, role) values
  ('00000000-0000-0000-0000-000000000001', 'coach'),
  ('00000000-0000-0000-0000-000000000002', 'analyst'),
  ('00000000-0000-0000-0000-000000000003', 'medical'),
  ('00000000-0000-0000-0000-000000000004', 'viewer');
insert into public.athletes (id, name) values ('i1', 'Rider One'), ('i2', 'Rider Two'), ('i3', 'Rider Out');
insert into public.rider_accounts (user_id, athlete_id) values
  ('00000000-0000-0000-0000-000000000006', 'i1'),
  ('00000000-0000-0000-0000-000000000007', 'i2'),
  ('00000000-0000-0000-0000-000000000008', 'i3');

insert into public.kit_rounds (id, name, closes_at)
values ('10000000-0000-0000-0000-000000000000', 'Test Round', now() + interval '1 day');
insert into public.kit_payment_details (round_id, account_holder, iban)
values ('10000000-0000-0000-0000-000000000000', 'Test Team', 'DE00TEST00000000000000');

-- 1–5 are team kit (5 = bibs with leg length); A is also sold as extra kit.
insert into public.kit_products (id, name, sizes, price_cents, team_kit, leg_length_allowed, active, sort_order) values
  ('20000000-0000-0000-0000-000000000001', 'A Jersey', '{S,M}', 4000, true, false, true, 1),
  ('20000000-0000-0000-0000-000000000002', 'Vest', '{S,M}', 3000, true, false, true, 2),
  ('20000000-0000-0000-0000-000000000003', 'Socks', '{S,M}', 1000, true, false, true, 3),
  ('20000000-0000-0000-0000-000000000004', 'Helmet', '{S,M}', 9000, true, false, true, 4),
  ('20000000-0000-0000-0000-000000000005', 'Bibs', '{S,M}', 6000, true, true, true, 5),
  ('20000000-0000-0000-0000-000000000006', 'B Cap', '{One size}', 2550, false, false, true, 6),
  ('20000000-0000-0000-0000-000000000007', 'Old Jacket', '{S}', 5000, false, false, false, 7);

insert into public.kit_participants (id, round_id, athlete_id) values
  ('30000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000000', 'i1'),
  ('30000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000000', 'i2');

create function public.test_as(p_user integer) returns void language sql as $$
  select set_config('request.jwt.claims', format(
    '{"sub": "00000000-0000-0000-0000-00000000000%s", "role": "authenticated"}', p_user), true);
$$;
-- Five team kit items in one size, with a leg length for the bibs.
create function public.test_team(p_size text default 'S', p_leg integer default 0) returns jsonb language sql as $$
  select jsonb_agg(jsonb_build_object('product_id', '20000000-0000-0000-0000-00000000000' || n, 'size', p_size,
                                      'leg_cm', case when n = 5 then p_leg else 0 end))
    from generate_series(1, 5) n;
$$;
-- One extra line: product number, quantity, size, leg length.
create function public.test_extra(p_n integer, p_quantity integer, p_size text default 'S', p_leg integer default 0)
returns jsonb language sql as $$
  select jsonb_build_array(jsonb_build_object('product_id', '20000000-0000-0000-0000-00000000000' || p_n,
    'size', p_size, 'leg_cm', p_leg, 'quantity', p_quantity));
$$;
-- 2 × A and 1 × B.
create function public.test_extras() returns jsonb language sql as $$
  select public.test_extra(1, 2) || public.test_extra(6, 1, 'One size');
$$;
create function public.test_amount(p_participant integer) returns integer language sql as $$
  select amount_due_cents from public.v_kit_orders
   where participant_id = ('30000000-0000-0000-0000-00000000000' || p_participant)::uuid;
$$;

-- The round's clock ---------------------------------------------------------------
-- Test 7 at the exact times, on the closing time the migration sets.

select is(public.kit_round_status_at(timestamp '2026-12-30 00:00' at time zone 'Europe/Berlin', null, null,
  '2026-12-29 23:59:59.999+01'), 'open', 'round: open at 23:59 on 29 December in Leipzig');
select is(public.kit_round_status_at(timestamp '2026-12-30 00:00' at time zone 'Europe/Berlin', null, null,
  '2026-12-30 00:00+01'), 'closed', 'round: closed at 00:00 on 30 December in Leipzig');
insert into public.kit_rounds (name, closes_at, created_at)
values ('Real Dates', timestamp '2026-12-30 00:00' at time zone 'Europe/Berlin', now() - interval '1 year');
select is((select payment_due_on from public.kit_rounds where name = 'Real Dates'), date '2027-01-12',
  'round: payment is due 14 days after the last order day');
select is(public.kit_closed_message(timestamp '2026-12-30 00:00' at time zone 'Europe/Berlin'),
  'Orders closed on 29 December 2026. Ask the coach if something is wrong.', 'round: the closed message has its date');
select is(public.kit_payment_status_on(0, 'confirmed', false, '2027-01-12', '2027-02-01'), 'nothing_to_pay', 'payment: nothing to pay');
select is(public.kit_payment_status_on(100, 'closed', false, '2027-01-12', '2027-02-01'), 'not_final', 'payment: not final before confirming');

-- Rider One orders ------------------------------------------------------------------

select public.test_as(6);
set local role authenticated;

-- 1. Team kit only.
select lives_ok($$select public.save_kit_order(public.test_team())$$, '1: five sizes and no extras are saved');
select results_eq($$select amount_due_cents, payment_status::text from public.v_kit_orders$$,
  $$values (0, 'nothing_to_pay')$$, '1: amount due €0.00, Nothing to Pay');
select is((select count(*)::int from public.kit_order_lines), 5, '1: one piece of each team kit item');

-- 2. With extras.
select lives_ok($$select public.save_kit_order(public.test_team('M', 4), public.test_extras())$$, '2: saved with extras');
select results_eq($$select amount_due_cents, payment_status::text from public.v_kit_orders$$,
  $$values (10550, 'not_final')$$, '2: amount due €105.50, Not Final Yet');
select is((select leg_cm from public.kit_order_lines where product_id = '20000000-0000-0000-0000-000000000005'), 4,
  '2: the bibs keep their leg length');
-- 8. Two saves so far.
select is((select count(*)::int from public.kit_orders), 1, '8: saving twice leaves one order');
select is((select count(*)::int from public.kit_order_lines), 7, '8: and only the last lines');

-- 3. A size missing: the saved order stays.
select throws_ok($$select public.save_kit_order(public.test_team() - 1)$$, 'P0001',
  'Choose a size for every team kit item. Missing: Vest.', '3: a missing size is refused');
select throws_ok($$select public.save_kit_order(jsonb_set(public.test_team(), '{2,size}', '""'))$$, 'P0001',
  'Choose a size for every team kit item. Missing: Socks.', '3: an empty size is refused');
select throws_ok($$select public.save_kit_order(null)$$, 'P0001', null, '3: no team kit at all is refused');
select is(public.test_amount(1), 10550, '3: nothing was saved');

-- 4. Bad lines.
select throws_ok($$select public.save_kit_order(public.test_team('5XL'))$$, 'P0001', null, '4: a team kit size the product does not offer');
select throws_ok($$select public.save_kit_order(public.test_team(), public.test_extra(1, 1, 'XL'))$$, 'P0001',
  'Choose a size for A Jersey from the list.', '4: an extra size the product does not offer');
select throws_ok($$select public.save_kit_order(public.test_team(), public.test_extra(1, 1, 'S', 2))$$, 'P0001',
  'A Jersey has no leg length to choose.', '4: leg length on a jersey');
select throws_ok($$select public.save_kit_order(public.test_team('S', 3))$$, 'P0001', null, '4: a leg length that does not exist');
select throws_ok($$select public.save_kit_order(public.test_team(), public.test_extra(1, 0))$$, 'P0001', null, '4: quantity 0');
select throws_ok($$select public.save_kit_order(public.test_team(), public.test_extra(1, 11))$$, 'P0001', null, '4: quantity 11');
select throws_ok($$select public.save_kit_order(public.test_team(), public.test_extra(1, 5) || public.test_extra(1, -1))$$, 'P0001', null,
  '4: a negative quantity cannot hide in a merged line');
select throws_ok($$select public.save_kit_order(public.test_team(), public.test_extra(1, 6) || public.test_extra(1, 5))$$, 'P0001', null,
  '4: two lines that merge to 11');
select throws_ok($$select public.save_kit_order(public.test_team() || public.test_extra(1, 1, 'M'))$$, 'P0001', null,
  '4: a second free piece of a team kit item');
select throws_ok($$select public.save_kit_order(jsonb_set(public.test_team(), '{0,quantity}', '2'))$$, 'P0001', null,
  '4: two free pieces in one line');
select throws_ok($$select public.save_kit_order(public.test_team() || public.test_extra(6, 1, 'One size'))$$, 'P0001',
  'B Cap is not a team kit item.', '4: an extra product as free team kit');
select throws_ok($$select public.save_kit_order(public.test_team(),
  '[{"product_id": "99999999-0000-0000-0000-000000000000", "size": "S", "quantity": 1}]')$$, 'P0001', null, '4: an unknown product');
select is(public.test_amount(1), 10550, '4: the saved order is unchanged');

-- Merging (rule 2.4.4).
select lives_ok($$select public.save_kit_order(public.test_team(),
  public.test_extra(5, 1, 'S', 2) || public.test_extra(5, 2, 'S', 2) || public.test_extra(5, 1, 'S', 0))$$, 'extras: same line twice');
select results_eq($$select leg_cm, quantity from public.kit_order_lines where not team_kit order by leg_cm$$,
  $$values (0, 1), (2, 3)$$, 'extras: same product, size and leg length are merged');

-- 5. A price from the browser.
select lives_ok($$select public.save_kit_order(public.test_team(),
  jsonb_set(jsonb_set(public.test_extras(), '{0,price_cents}', '100'), '{0,unit_price_cents}', '100'))$$, '5: a price is sent');
select is((select unit_price_cents from public.kit_order_lines
            where product_id = '20000000-0000-0000-0000-000000000001' and not team_kit), 4000, '5: the order stores €40.00');

-- 6. A price change after saving.
reset role;
update public.kit_products set price_cents = 4500 where id = '20000000-0000-0000-0000-000000000001';
set local role authenticated;
select is(public.test_amount(1), 10550, '6: the saved order stays at €105.50');
select lives_ok($$select public.save_kit_order(public.test_team(), public.test_extras())$$, '6: she saves again');
select is(public.test_amount(1), 11550, '6: now it is €115.50');

-- 12. Inactive products.
select throws_ok($$select public.save_kit_order(public.test_team(), public.test_extra(7, 1))$$, 'P0001',
  'Old Jacket is no longer available.', '12: an inactive product cannot be added');
select is((select count(*)::int from public.kit_products), 6, '12: she does not see it');
reset role;
update public.kit_products set active = false where id = '20000000-0000-0000-0000-000000000006';
set local role authenticated;
select lives_ok($$select public.save_kit_order(public.test_team('M'), public.test_extras())$$, '12: an order that contains it keeps it');
select ok(exists (select 1 from public.kit_products where name = 'B Cap'), '12: and she still sees it');
select throws_ok($$select public.save_kit_order(public.test_team(), public.test_extra(6, 2, 'One size'))$$, 'P0001', null,
  '12: but not more of it');

-- 9. Another rider's order, and no way around the function.
select throws_ok($$select public.save_kit_order(public.test_team(), '[]', '30000000-0000-0000-0000-000000000002')$$, '42501',
  'You can only save your own kit order.', '9: a teammate''s order cannot be saved');
select throws_ok($$update public.kit_order_lines set unit_price_cents = 1$$, '42501', null, '9: no direct write to lines');
select throws_ok($$update public.kit_orders set paid_at = now()$$, '42501', null, '9: no direct write to orders');
select throws_ok($$update public.kit_rounds set closes_at = now() + interval '1 year'$$, '42501', null, '9: no write to the round');
select lives_ok($$update public.kit_products set price_cents = 1$$, '9: a price update runs');
select is((select price_cents from public.kit_products where name = 'A Jersey'), 4500, '9: and changes nothing');
select throws_ok($$insert into public.kit_participants (round_id, athlete_id)
  values ('10000000-0000-0000-0000-000000000000', 'i3')$$, '42501', null, '9: cannot add participants');
select is_empty('select 1 from public.kit_payment_details', '9: no payment details');

select public.test_as(7);
select is((select count(*)::int from public.kit_orders) + (select count(*)::int from public.kit_order_lines)
  + (select count(*)::int from public.v_kit_orders), 0, '9: Rider Two sees nothing of Rider One''s order');
select is((select count(*)::int from public.kit_participants), 1, '9: and only her own participation');

-- 10. Not a participant.
select public.test_as(8);
select throws_ok($$select public.save_kit_order(public.test_team())$$, '42501',
  'You are not part of this kit order. Ask the coach.', '10: a rider who is not a participant');

-- 7. The closing time, against the server clock.
reset role;
update public.kit_rounds set closes_at = clock_timestamp() where name = 'Test Round';
select public.test_as(6);
set local role authenticated;
select throws_like($$select public.save_kit_order(public.test_team())$$, 'Orders closed on %. Ask the coach if something is wrong.',
  '7: refused from the closing time');
select is(public.test_amount(1), 11550, '7: the earlier order is unchanged');

-- The coach corrects any order until the kit is ordered.
select public.test_as(1);
select lives_ok($$select public.save_kit_order(public.test_team(), '[]', '30000000-0000-0000-0000-000000000002')$$,
  'coach: enters an order after the round has closed');
select is((select count(*)::int from public.v_kit_orders), 2, 'coach: sees every order');
reset role;
update public.kit_rounds set confirmed_at = now(), ordered_at = now() where name = 'Test Round';
set local role authenticated;
select throws_ok($$select public.save_kit_order(public.test_team(), '[]', '30000000-0000-0000-0000-000000000002')$$, 'P0001',
  'The kit has been ordered. Orders can no longer change.', 'coach: not after it is ordered');

-- 11. Other staff and signed-out users.
create function pg_temp.kit_rows() returns bigint language sql as $$
  select (select count(*) from public.kit_rounds) + (select count(*) from public.kit_payment_details)
       + (select count(*) from public.kit_products) + (select count(*) from public.kit_participants)
       + (select count(*) from public.kit_orders) + (select count(*) from public.kit_order_lines);
$$;
select ok(pg_temp.kit_rows() > 0, '11: the coach sees rows');
select public.test_as(2);
select is(pg_temp.kit_rows(), 0::bigint, '11: the analyst reads nothing');
select public.test_as(3);
select is(pg_temp.kit_rows(), 0::bigint, '11: medical reads nothing');
select public.test_as(4);
select is(pg_temp.kit_rows(), 0::bigint, '11: the viewer reads nothing');
select throws_ok($$select public.save_kit_order(public.test_team())$$, '42501', null, '11: a viewer cannot order');
reset role;
set local role anon;
select throws_ok($$select 1 from public.kit_products$$, '42501', null, '11: signed out, no products');
select throws_ok($$select public.save_kit_order('[]')$$, '42501', null, '11: signed out, no ordering');
reset role;

select * from finish();
rollback;
