# Code0 development log

How I used the Code0 VS Code extension (CodeZero, with Claude as the AI provider) while working on SplitMate. For each task: what I asked, what it produced, what I checked or changed myself, and the result.

## 1. Understanding the request flow for adding an expense
- **What I asked Code0:** to explain how a `POST /api/groups/:groupId/expenses` request flows through the router, validation, the model and the error handler.
- **What it suggested:** it listed the directories, read `app.js` and five other files, then traced the request: `app.js` mounts the router, `validateBody` runs the zod schema and stops bad input with a 400, the handler calls `loadGroup`, `assertMembers` and `Expense.create` (converting rupees to paise with `toPaise`), and anything thrown ends up in `errorHandler`. It pointed out that zod and Mongoose are two deliberate layers of validation.
- **What I verified or changed myself:** I opened each file and checked the line numbers it cited (`app.js:12`, `groups.js:71`, `schemas.js:23` and `:35`); they were right. It missed a few details I confirmed in the code:
  - a malformed group id returns 400 `INVALID_ID` before the database is queried, not only the 404 it mentioned;
  - `splitAmong` also rejects duplicate member ids;
  - validation errors carry a `details` array, so not every error has exactly `{ code, message }`;
  - async errors reach `errorHandler` because Express 5 forwards rejected promises automatically; on Express 4 this would need a wrapper.
- **Outcome:** no code change. I now have a clear map of the request path, and I used it to check that every failure case returns the documented error shape.

## 2. Fixing the `react(set-state-in-effect)` lint warning
- **What I asked Code0:** why oxlint flags `client/src/pages/GroupDetail.jsx` line 42 with `react(set-state-in-effect)`, and what a clean fix would be.
- **What it suggested:** it explained that the effect started an async load that sets state, with no cleanup, so a slow response for an old `groupId` (or after leaving the page) could still update the screen. It rewrote the effect to depend on `groupId` directly, load the data itself, and use an `active` flag that the cleanup function sets to `false`, so a stale response is ignored. `refresh()` stays for reloads after adding an expense, deleting one or recording a payment.
- **What I verified or changed myself:**
  - ran `npm run lint`: the warning is gone, 0 warnings;
  - ran `npm run build`: builds cleanly;
  - opened a group in the browser, added an expense and checked that the expense list, balances and settle-up all updated, with no console errors.
  
  Two things I noticed: its explanation is about stale updates, while the rule itself is about calling `setState` synchronously from an effect, so the fix is right but the reasoning only partly matches the rule. And the fix copies the same five API calls that `refresh()` makes, so the loading code now lives in two places.
- **Follow-up in the same session:** I asked Code0 to remove the duplication. It added a module-level `fetchAll(groupId)` helper (outside the component, since it uses no state or hooks) and made both the effect and `refresh()` call it, keeping the `active` guard. I re-ran lint and the build and opened another group in the browser: everything loaded and there were no console errors. The five `setX` calls are still repeated in both places; I left that, since merging them would make the stale-response guard harder to read.
- **Outcome:** lint is clean, the page no longer risks showing data from a previous group, and the data loading lives in one place.

## 3. Reviewing the settle-up algorithm
- **What I asked Code0:** to explain `minimizeSettlements` in `server/src/services/balance.js`, say whether the greedy approach is always optimal, and give a counterexample if not.
- **What it suggested:** it explained the loop (sort creditors and debtors by amount, match the largest of each, pay the smaller amount, drop whoever reaches zero), why it ends in at most *n − 1* payments, and that the true minimum is *n − k*, where *k* is the largest number of separate groups whose balances sum to zero. Finding *k* is NP-hard. Its counterexample: A +7, B +5, C −3, D −4, E −5. Greedy gives 4 payments, but {B, E} and {A, C, D} each sum to zero, so 3 payments are enough (E→B 5, C→A 3, D→A 4).
- **What I verified or changed myself:** I ran the counterexample through the real function with Node. It returned exactly the 4 payments Code0 traced (E→A 5, D→B 4, C→A 2, C→B 1). I also checked the code comment it quoted (line 49) and that the lists are re-sorted on every pass (lines 62–63). One claim was too strong: it said the gap from optimal is "at most a payment or two" for groups of up to 10. Nothing in the algorithm guarantees that bound: the only guarantee is at most *n − 1* payments, and how many extra payments greedy makes depends on the balances.
- **Outcome:** no code change. The README's known limitations already say greedy can suggest more payments than the minimum; this gave me a concrete example to explain it with. An exact search over zero-sum subsets would be feasible for small groups if it ever mattered.

## 4. Testing deleting an expense after a partial payment
- **What I asked Code0:** to add an API test that records an expense, records a partial settlement, deletes the expense, and checks the balances are still correct.
- **What it suggested:** before writing the test it read `api.test.js` and `balance.js` and worked out the expected values in paise: ₹600 paid by Asha and split between two people leaves Asha +30000 and Bilal −30000; after Bilal pays ₹100 it is +20000 / −20000; after the expense is deleted the payment still exists, so Asha −10000 and Bilal +10000. It checks the balances both before and after the delete. Its first edit put the test outside the `describe` block; it noticed, re-read the file and fixed the brackets itself, then ran the suite.
- **What I verified or changed myself:** I checked the expected numbers by hand (₹300 owed, minus ₹100 paid, then the ₹100 has to come back once the expense is gone), confirmed the test sits inside `describe('expenses and balances')`, and ran `npm test`: 28 tests pass.
- **Outcome:** a new regression test. It also made a product decision visible: deleting an expense does not undo payments already recorded against it, so the payer ends up owed money back. That is consistent, because balances are always computed from the records, and I added it to the README's known limitations.

