# Kit Orders: Task for the Coding Agent

Prepared on 22 December 2026 for the `prolog-moneyball` repo. It covers the business logic of kit orders in the rider portal: what riders order, what they pay, when orders close, and who sees what.

**Riders must be able to order as early as possible. Orders close on 29 December 2026.** Task 15.1 comes first. The coach tools can follow while riders are ordering.

## 0. Kick-Off Prompt

Save this file as `docs/kit-orders-agent-guide.md`, open the repo in VS Code and paste:

```text
Read CLAUDE.md, docs/knowledge-base.md (§5, §11, §12) and docs/kit-orders-agent-guide.md.
Build tasks 15.0 to 15.3 in order. One task = one branch and one PR, each stacked on the
one before. The rules in the guide are agreed with Kosta: write them into the knowledge
base in 15.0, then implement them. Never merge, never touch the live database, and never
commit prices, bank details or rider data. If a rule you need is missing, stop and ask.
Start with 15.0 and 15.1: riders need to order before 29 December 2026.
```

## 1. Decisions

| Item                  | Rule                                                                                                                             | Status  |
| --------------------- | -------------------------------------------------------------------------------------------------------------------------------- | ------- |
| Team kit              | Free for every participant, one of each: Reactive jersey, Vest Plus, X Print bibs, Vortex Dusk socks, Limar Air Atlas UAP helmet | agreed  |
| Participants          | 14 people                                                                                                                        | agreed  |
| Extra kit             | Riders can buy any active product, including more of the team kit items                                                          | agreed  |
| Prices                | Fixed price per piece, entered by the coach. It is exactly what the rider pays: the app adds nothing and shows no VAT line       | agreed  |
| Order deadline        | 29 December 2026                                                                                                                 | agreed  |
| Deadline time         | 23:59 Leipzig time (closed from 30 December 2026, 00:00 Europe/Berlin)                                                           | default |
| Payment               | Bank transfer within 14 days, extra kit only                                                                                     | agreed  |
| Payment due date      | 14 days counted from the order deadline: 12 January 2027, the same for everyone                                                  | default |
| Bib leg length        | X Print only: standard, +2, +4 or +6 cm, no extra charge to the rider                                                            | default |
| Bib pad               | K9 for everyone, no choice shown                                                                                                 | default |
| Below Gobik's minimum | The coach decides per product: order anyway, or cancel the extra pieces                                                          | default |

"Default" means Kosta has not confirmed it. Build it as written and keep dates, prices and minimums as data, so a change needs no code. List the defaults in the PR for 15.0.

## 2. Business Rules

### 2.1 Order Round

1. All orders belong to one round, "Kit 2027". A round holds its closing time, payment due date, payment details and status.
2. The status moves forward only, except for rule 3: `open` → `closed` → `confirmed` → `ordered`.
   - **open:** riders create and change their orders.
   - **closed:** starts by itself when the closing time passes. Compare against the server clock on every write; do not rely on a scheduled job or the browser.
   - **confirmed:** the coach has checked the minimums and confirms. Totals are now final and payment details appear.
   - **ordered:** the coach has placed the order with the suppliers. Nothing changes any more except payment status.
3. The coach can move the closing time while the round is open or closed. Moving a closed round to a later time reopens it.

### 2.2 Products

1. A product has: name, short description, sizes, price in cents, minimum pieces (optional), product link (optional), leg length allowed (yes/no), team kit item (yes/no), active (yes/no) and sort order.
2. An inactive product cannot be added. Orders that already contain it keep it.
3. Money is stored and calculated in whole cents, never as floating point. Show it as €40.00.
4. Supplier purchase prices are not stored in the app at all.

### 2.3 Participants

1. The coach decides who takes part. Do not assume every row in `athletes` does: test athletes may be in there.
2. A participant is a rider linked to `athletes`, or a person entered by name only (someone without a login).
3. A rider who is not a participant sees "You are not part of this kit order. Ask the coach." and cannot save.
4. The coach enters orders for people without a login, and can enter or correct anyone's order until the round is `ordered`.

### 2.4 A Rider's Order

1. One order per participant per round. It has two parts:
   - **Team kit:** exactly one piece of every team kit item, quantity 1, price 0. She chooses only the size, plus leg length for the bibs.
   - **Extra kit:** any number of lines, each with product, size, leg length where allowed, and quantity 1 to 10.
2. She must choose a size for all five team kit items before she can save. Extra kit is optional.
3. The size must be one the product offers. Leg length is allowed only where the product allows it, and defaults to standard.
4. Two extra lines with the same product, size and leg length are merged into one.
5. **Save Order** saves everything at once or nothing. There are no drafts on the server: a saved order counts, an unsaved one does not. Say this on the page.
6. She can reopen and change her order until the round closes. Afterwards it is read only.
7. If the round closes while she is editing, the save is refused with: "Orders closed on 29 December 2026. Ask the coach if something is wrong." Use the round's real date.

### 2.5 Price and Total

1. The server sets every price from the product table. A price sent by the browser is ignored.
2. Each extra line stores the unit price at the time of saving. A later price change does not alter saved orders. If she saves again, current prices apply.
3. Amount due = sum of quantity × stored unit price over extra lines that are not cancelled. Team kit never adds to it.

### 2.6 Minimum Quantities

1. Pieces per product = team kit pieces + extra pieces, across all participants, sizes and leg lengths.
2. Compare with the product's minimum and show the coach "OK" or "Short by 3". A product without a minimum shows "No minimum set". A product nobody ordered needs no decision.
3. Nothing is cancelled automatically. For each product that is short, the coach chooses **Order Anyway** or **Cancel Extra Pieces**, after the round has closed.
4. Cancelling a product cancels its extra lines only. They stay visible to the rider as "Cancelled: not enough orders", and leave her amount due and the supplier export.
5. The round cannot be confirmed while a product that is short has no decision.

### 2.7 Payment

1. There is no online payment. Riders transfer the money and the coach ticks it off.
2. Payment status is worked out from the data, not stored as free text:

| Status         | When                                                           |
| -------------- | -------------------------------------------------------------- |
| Nothing to Pay | amount due is 0                                                |
| Not Final Yet  | amount due above 0, round `open` or `closed`                   |
| To Pay         | round `confirmed` or `ordered`, not paid, due date not passed  |
| Overdue        | the same, after the due date (from 13 January 2027 in Leipzig) |
| Paid           | the coach has marked it paid                                   |

3. While the round is not confirmed, the page says: "Please do not transfer money yet. We confirm the final amount after orders close."
4. From `confirmed`, a rider with an amount due sees the amount, due date, account holder, IBAN and a payment reference: `KIT27` and her name.
5. Account holder and IBAN are entered by the coach and stored in the database. Confirming is refused while they are empty and anyone has an amount due.
6. Only the coach marks an order paid or undoes it. Store who did it and when.
7. If a coach correction changes the amount due on a paid order, clear the paid mark and tell the coach.
8. Overdue is only a label. Nothing is cancelled automatically, and unpaid orders do not block the supplier order. The coach sees a warning with the names before marking the round `ordered`.

### 2.8 Coach Overview

1. **Who has ordered:** every participant with Ordered or Missing, so the coach can remind them.
2. **Pieces:** per product, size and leg length, split into team kit and extra, with the minimum check.
3. **Money:** amount due per person, payment status, total due and total paid.
4. **Supplier export (CSV):** product, size, leg length, pieces. No rider names and no prices. Cancelled lines are left out. Available from `closed`.
5. **Packing list (CSV):** participant, product, size, leg length, pieces, team kit or extra.

## 3. Who Can Do What

| Action                                      | Rider                                   | Coach    | Analyst, medical, viewer | Signed out |
| ------------------------------------------- | --------------------------------------- | -------- | ------------------------ | ---------- |
| See active products and prices              | yes                                     | yes      | no                       | no         |
| See and save an order                       | her own only                            | anyone's | no                       | no         |
| See teammates' orders, sizes or payments    | no                                      | yes      | no                       | no         |
| See payment details                         | hers, once confirmed with an amount due | yes      | no                       | no         |
| Manage products, participants and the round | no                                      | yes      | no                       | no         |
| Mark paid, cancel extra pieces, export      | no                                      | yes      | no                       | no         |

Follow the pattern of `event_entries`: `is_rider()`, `current_athlete_id()` and `has_role('coach')`. Never widen a staff policy. Riders get no direct write access to order lines or prices. They save through one database function that checks the round, participant, products, sizes and quantities, sets the prices, and replaces the order in one transaction.

## 4. Product List

Names only. **Prices are not in this file because the repo is public.** Kosta has them in `kit-catalogue-2027.csv`, kept outside the repo in `~/prolog-data/`, with sizes, links and minimums.

| Product                          | Team kit | Leg length | Minimum pieces |
| -------------------------------- | -------- | ---------- | -------------- |
| Reactive Jersey                  | yes      | –          | 5              |
| CX Pro Jersey                    | –        | –          | 5              |
| Vanquish Long Sleeve Jersey      | –        | –          | 5              |
| Vest Plus                        | yes      | –          | 5              |
| X Print Bib Shorts               | yes      | yes        | 5              |
| Frontier Print Aerosuit (gravel) | –        | –          | 5              |
| Madison Aerosuit                 | –        | –          | 5              |
| Kaba Arm Warmers                 | –        | –          | 5              |
| Vortex Dusk Socks                | yes      | –          | 5              |
| Team Trucker Cap                 | –        | –          | 10             |
| Artic Winter Jacket              | –        | –          | 5              |
| Limar Air Atlas UAP Helmet       | yes      | –          | not known      |

For local work and tests, put invented prices and fictional riders in `seed.sql`.

## 5. Tasks

- **15.0 Knowledge base and TODO.** Write sections 1 to 3 into KB §5, §11 and §12, and add Phase 15 to `docs/TODO.md`. The rider portal now has four pages: Dashboard, Calendar, Kit, My Profile. AC: docs only.
- **15.1 Riders can order.** Migration for round, products, participants and orders, with policies and the save function. Kit page at `/me/kit` with a tab in the portal on desktop and phone (the phone bar has three columns today). It shows team kit sizes, extra kit, total, deadline and Save Order. Add a script that turns the catalogue CSV into SQL and writes it outside the repo; it refuses to write inside it. Kosta runs that SQL himself. The runbook explains how, including adding participants. AC: section 6, tests 1 to 12; component tests; a Playwright test at phone width.
- **15.2 Coach overview.** Kit page for the coach: who has ordered, pieces and minimums, entering and correcting orders, managing products, participants and the closing time, and both exports. AC: tests 13 to 16.
- **15.3 Confirm and pay.** Minimum decisions, confirming the round, payment details, payment status for riders, marking paid, marking as ordered. AC: tests 17 to 22.

**Not in this version:** online payment, emails and reminders, returns and exchanges, stock, several rounds at once in the UI, the public demo (hide Kit there).

If 15.1 cannot be live by 24 December 2026, tell Kosta straight away so he can collect sizes another way.

## 6. Acceptance Tests

Database rules in pgTAP, screens in Vitest or Playwright. Prices are invented: product A costs €40.00, product B €25.50.

**Ordering**

1. A rider picks five team kit sizes and no extras: saved, amount due €0.00, Nothing to Pay.
2. The same with 2 × A and 1 × B as extras: amount due €105.50.
3. One team kit size missing: refused, nothing saved.
4. A size the product does not offer, leg length on a jersey, quantity 0 or quantity 11: each refused.
5. The browser sends €1.00 for A: the order stores €40.00.
6. A's price changes to €45.00 after saving: the saved order stays at €105.50. After she saves again it is €115.50.
7. Save at 23:59 on 29 December 2026 in Leipzig: accepted. At 00:00 on 30 December: refused, and the earlier order is unchanged.
8. Saving twice leaves one order, not two.
9. A rider reads or changes another rider's order: no rows, or refused.
10. A rider who is not a participant: refused.
11. Analyst, medical, viewer and signed-out users read orders, products and payment details: nothing.
12. An inactive product cannot be added.

**Coach overview**

13. The coach enters an order for a person without a login; it counts in pieces and in "who has ordered".
14. 14 participants with team kit and 3 extra Reactive jerseys: 17 pieces, "OK".
15. 3 extra Madison suits and a minimum of 5: "Short by 2".
16. The supplier export has no names and no prices, and its pieces match the overview.

**Confirm and pay**

17. Confirming with a short product and no decision, or without payment details while someone owes money: refused.
18. Cancel Extra Pieces on A: the €105.50 order becomes €25.50. Team kit is unchanged, and the rider sees the cancelled line.
19. Before confirming, a rider sees no IBAN. After confirming, she sees it only if she owes something.
20. Unpaid on 12 January 2027: To Pay. On 13 January: Overdue. After the coach marks it paid: Paid.
21. A rider tries to mark her own order as paid: refused.
22. A coach correction changes the amount of a paid order: the paid mark is cleared.

Add the new tables to the existing sweeps in `rider_accounts.test.sql` and `rls_coverage.test.sql`.
