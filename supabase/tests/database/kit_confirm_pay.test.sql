-- Kit orders: confirm and pay (TODO 15.3, KB §12): acceptance tests 17 to 22
-- of docs/kit-orders-agent-guide.md. Prices are invented: A €40.00, B €25.50.
begin;
truncate public.athletes, public.sync_runs, public.edit_history, public.kit_rounds, public.kit_products cascade;
delete from auth.users where email in ('coach@example.com', 'viewer@example.com', 'rider@example.com');
create extension if not exists pgtap with schema extensions;

select plan(59);

-- Fixtures (as postgres) ------------------------------------------------------

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-000000000001', 'coach@test.local'),
  ('00000000-0000-0000-0000-000000000002', 'analyst@test.local'),
  ('00000000-0000-0000-0000-000000000006', 'rider.one@test.local'),
  ('00000000-0000-0000-0000-000000000007', 'rider.two@test.local');
insert into public.staff (user_id, role) values
  ('00000000-0000-0000-0000-000000000001', 'coach'), ('00000000-0000-0000-0000-000000000002', 'analyst');
insert into public.athletes (id, name) values ('i1', 'Rider One'), ('i2', 'Rider Two');
insert into public.rider_accounts (user_id, athlete_id) values
  ('00000000-0000-0000-0000-000000000006', 'i1'), ('00000000-0000-0000-0000-000000000007', 'i2');
insert into public.kit_rounds (id, name, closes_at)
values ('10000000-0000-0000-0000-000000000000', 'Test Round', now() + interval '1 day');
-- A: 2 team + 2 extra pieces against a minimum of 5, short by 1. B has none.
insert into public.kit_products (id, name, sizes, price_cents, team_kit, min_pieces, sort_order) values
  ('20000000-0000-0000-0000-000000000001', 'A Jersey', '{S,M}', 4000, true, 5, 1),
  ('20000000-0000-0000-0000-000000000002', 'B Cap', '{S}', 2550, false, null, 2);
insert into public.kit_participants (id, round_id, athlete_id) values
  ('30000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000000', 'i1'),
  ('30000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000000', 'i2');

create function public.test_as(p_user integer) returns void language sql as $$
  select set_config('request.jwt.claims', format(
    '{"sub": "00000000-0000-0000-0000-00000000000%s", "role": "authenticated"}', p_user), true);
$$;
-- One free A, plus extra pieces of A and B; true when a paid mark was cleared.
create function public.test_save(p_a integer, p_b integer, p_participant integer default null)
returns boolean language sql as $$
  select paid_mark_cleared from public.save_kit_order(
    '[{"product_id": "20000000-0000-0000-0000-000000000001", "size": "M"}]',
    (select coalesce(jsonb_agg(jsonb_build_object('product_id', '20000000-0000-0000-0000-00000000000' || n,
              'size', 'S', 'quantity', q)), '[]')
       from (values (1, p_a), (2, p_b)) x (n, q) where q > 0),
    ('30000000-0000-0000-0000-00000000000' || p_participant)::uuid);
$$;
create function public.test_order(p_participant integer) returns uuid language sql as $$
  select id from public.kit_orders
   where participant_id = ('30000000-0000-0000-0000-00000000000' || p_participant)::uuid;
$$;
create function public.test_state(p_participant integer) returns text language sql as $$
  select amount_due_cents || ' ' || payment_status from public.v_kit_orders
   where participant_id = ('30000000-0000-0000-0000-00000000000' || p_participant)::uuid;
$$;
\set round '''10000000-0000-0000-0000-000000000000'''
\set a '''20000000-0000-0000-0000-000000000001'''
\set b '''20000000-0000-0000-0000-000000000002'''

select public.test_as(6);
set local role authenticated;
select is(public.test_save(2, 1), false, 'Rider One orders 2 × A and 1 × B');
select is(public.test_state(1), '10550 not_final', 'and owes €105.50, not final');
select public.test_as(7);
select is(public.test_save(0, 0), false, 'Rider Two orders team kit only');

-- While open --------------------------------------------------------------------

select public.test_as(1);
select throws_ok(format('select public.confirm_kit_round(%L)', :round), 'P0001',
  'Orders are still open. Confirm the round after they close.', 'open: cannot confirm');
select throws_ok(format($$select public.choose_kit_minimum(%L, %L, 'order_anyway')$$, :round, :a), 'P0001', null,
  'open: no choices yet');
select throws_ok(format('select public.mark_kit_round_ordered(%L)', :round), 'P0001', null, 'open: cannot be ordered');
select throws_ok('select public.set_kit_order_paid(public.test_order(1), true)', 'P0001', null, 'open: cannot be paid');
select public.set_kit_closing_time(:round, '2020-01-01 23:59');

-- 17 and 18. Closed -----------------------------------------------------------------

select throws_ok(format('select public.confirm_kit_round(%L)', :round), 'P0001',
  'Choose Order Anyway or Cancel Extra Pieces first for: A Jersey.', '17: refused while a short product has no decision');
select throws_ok(format($$select public.choose_kit_minimum(%L, %L, 'cancel_extra')$$, :round, :b), 'P0001',
  'This product is not below its minimum.', 'closed: no choice for a product without a minimum');
select lives_ok(format($$select public.choose_kit_minimum(%L, %L, 'cancel_extra')$$, :round, :a), '18: Cancel Extra Pieces on A');
select is(public.test_state(1), '2550 not_final', '18: €105.50 becomes €25.50');
select results_eq(format('select team_pieces, extra_pieces, cancelled_pieces, short_by, choice::text from public.v_kit_product_totals where product_id = %L', :a),
  $$values (2, 2, 2, 1, 'cancel_extra')$$, '18: only the extra pieces are cancelled');
select throws_ok(format('select public.confirm_kit_round(%L)', :round), 'P0001',
  'Enter the account holder and IBAN first: someone has an amount due.', '17: refused without payment details');

select public.test_as(6);
select results_eq($$select team_kit, cancelled from public.kit_order_lines order by team_kit, unit_price_cents desc$$,
  $$values (false, true), (false, false), (true, false)$$, '18: the rider sees her cancelled line, team kit unchanged');

-- Changing the choice, and what ends it.
select public.test_as(1);
select public.choose_kit_minimum(:round, :a, 'order_anyway');
select is(public.test_state(1), '10550 not_final', 'choice: Order Anyway brings the pieces back');
select public.choose_kit_minimum(:round, :a, 'cancel_extra');
select is(public.test_save(3, 1, 1), false, 'choice: a correction that reaches the minimum');
select is(public.test_state(1), '14550 not_final', 'choice: ends the cancellation');
select is((select count(*)::int from public.kit_minimum_choices), 0, 'choice: and the choice');
select public.test_save(2, 1, 1);
select public.choose_kit_minimum(:round, :a, 'cancel_extra');
update public.kit_products set min_pieces = 4 where id = :a;
select is(public.test_state(1), '10550 not_final', 'choice: so does a lower minimum');
update public.kit_products set min_pieces = 5 where id = :a;
select public.choose_kit_minimum(:round, :a, 'cancel_extra');
select public.set_kit_closing_time(:round, '2020-02-01 23:59');
select is(public.test_state(1), '2550 not_final', 'choice: kept when the round stays closed');
select public.set_kit_closing_time(:round, '2100-01-01 23:59');
select is((select count(*)::int from public.kit_minimum_choices), 0, 'choice: cleared when the round reopens');
select is(public.test_state(1), '10550 not_final', 'choice: and the cancelled pieces count again');
select public.set_kit_closing_time(:round, (current_date - 1) + time '23:59');
select public.choose_kit_minimum(:round, :a, 'cancel_extra');
select public.test_save(2, 1, 1);
select is(public.test_state(1), '2550 not_final', 'choice: a correction that stays short keeps the pieces cancelled');

-- Payment details ----------------------------------------------------------------------

select throws_ok(format($$insert into public.kit_payment_details values (%L, 'Test Team', 'not an iban')$$, :round), '23514', null,
  'payment details: an IBAN has a shape');
select lives_ok(format($$insert into public.kit_payment_details values (%L, 'Test Team', 'DE00TEST00000000000000')$$, :round),
  'payment details: the coach enters them');

-- 19. Who sees the IBAN.
select public.test_as(6);
select is_empty('select 1 from public.kit_payment_details', '19: before confirming, the rider sees no IBAN');
select public.test_as(1);
select lives_ok(format('select public.confirm_kit_round(%L)', :round), '17: confirmed with a choice and payment details');
select is((select status::text from public.v_kit_rounds), 'confirmed', 'the round is confirmed');
select throws_ok(format('select public.confirm_kit_round(%L)', :round), 'P0001', null, 'confirmed: not twice');
select throws_ok(format($$select public.choose_kit_minimum(%L, %L, 'order_anyway')$$, :round, :a), 'P0001', null, 'confirmed: choices are final');
select throws_ok(format($$select public.set_kit_closing_time(%L, '2100-01-01 23:59')$$, :round), 'P0001', null, 'confirmed: no reopening');
select public.test_as(6);
select is((select account_holder from public.kit_payment_details), 'Test Team', '19: after confirming, a rider who owes sees it');
select is((select payment_code from public.v_kit_rounds), 'KIT27', '19: with the payment code');
select public.test_as(7);
select is_empty('select 1 from public.kit_payment_details', '19: a rider who owes nothing does not');
select public.test_as(2);
select is_empty('select 1 from public.kit_payment_details', '19: nor does the analyst');
select is_empty('select 1 from public.kit_minimum_choices', 'analyst: no choices');

-- 20. To Pay, Overdue, Paid. ---------------------------------------------------------------

select is(public.kit_payment_status_on(2550, 'confirmed', false, '2027-01-12', '2027-01-12'), 'to_pay', '20: 12 January, To Pay');
select is(public.kit_payment_status_on(2550, 'confirmed', false, '2027-01-12', '2027-01-13'), 'overdue', '20: 13 January, Overdue');
select is(public.kit_payment_status_on(2550, 'ordered', false, '2027-01-12', '2027-01-13'), 'overdue', '20: the same once ordered');
select is(public.kit_payment_status_on(2550, 'confirmed', true, '2027-01-12', '2027-01-13'), 'paid', '20: marked paid, Paid');

-- 21. A rider cannot do any of the coach's steps.
select public.test_as(6);
select throws_ok('select public.set_kit_order_paid(public.test_order(1), true)', '42501', null, '21: a rider cannot mark her order paid');
select throws_ok('update public.kit_orders set paid_at = now()', '42501', null, '21: nor write it directly');
select throws_ok(format('select public.confirm_kit_round(%L)', :round), '42501', null, 'rider: cannot confirm');
select throws_ok(format('select public.mark_kit_round_ordered(%L)', :round), '42501', null, 'rider: cannot mark as ordered');
select throws_ok(format($$select public.choose_kit_minimum(%L, %L, 'order_anyway')$$, :round, :a), '42501', null, 'rider: no choices');
select throws_ok($$select public.write_kit_order('[]')$$, '42501', null, 'rider: only save_kit_order is callable');
select throws_ok($$select public.test_save(0, 0)$$, 'P0001', null, 'rider: cannot change a confirmed order');

select public.test_as(1);
select is(public.test_state(1), '2550 to_pay', '20: To Pay in the overview');
select throws_ok('select public.set_kit_order_paid(public.test_order(2), true)', 'P0001', null, 'paid: nothing to pay on team kit');
select public.set_kit_order_paid(public.test_order(1), true);
select is(public.test_state(1), '2550 paid', '20: Paid once the coach has marked it');
select results_eq('select paid_by, paid_at is not null from public.kit_orders where paid_at is not null',
  $$values ('00000000-0000-0000-0000-000000000001'::uuid, true)$$, 'paid: who and when is stored');
select public.set_kit_order_paid(public.test_order(1), false);
select is(public.test_state(1), '2550 to_pay', 'paid: undone');

-- 22. A correction after payment.
select public.set_kit_order_paid(public.test_order(1), true);
select is(public.test_save(0, 1, 1), false, '22: a correction with the same amount keeps the paid mark');
select is(public.test_save(0, 2, 1), true, '22: a new amount clears it and says so');
select is(public.test_state(1), '5100 to_pay', '22: the order is To Pay again');

-- Ordered: only the payment status changes.
select lives_ok(format('select public.mark_kit_round_ordered(%L)', :round), 'ordered: unpaid orders do not block it');
select throws_ok('select public.test_save(0, 1, 1)', 'P0001', null, 'ordered: no more corrections');
update public.kit_payment_details set iban = 'DE00OTHER0000000000000';
select is((select iban from public.kit_payment_details), 'DE00TEST00000000000000', 'ordered: payment details stay');
select public.set_kit_order_paid(public.test_order(1), true);
select is(public.test_state(1), '5100 paid', 'ordered: payments still change');
reset role;

select * from finish();
rollback;
