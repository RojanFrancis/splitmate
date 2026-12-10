# SplitMate

[![CI](https://github.com/RojanFrancis/splitmate/actions/workflows/ci.yml/badge.svg)](https://github.com/RojanFrancis/splitmate/actions/workflows/ci.yml)

SplitMate helps flatmates, hostel roommates and travel groups track shared expenses and settle up with the fewest payments.

Roommates take turns paying for groceries, Wi-Fi and trips, and quickly lose track of who owes whom. SplitMate records every expense, keeps a running balance for each person, and works out the smallest set of "A pays B" transfers that clears everything.

![Group page](docs/screenshots/group.png)

## Features

- **Groups:** create a group with 2 to 20 members.
- **Expenses:** record who paid, how much, and who shares it. The split is equal, and you can pick a subset of members.
- **Balances:** see at a glance who is owed money and who owes it.
- **Settle up:** get a short list of payments that clears every balance, and mark each one as paid.
- **History:** every expense and recorded payment is listed. Deleting an expense updates all balances.
- **Validation everywhere:** amounts must be positive with at most 2 decimals, payers and splits must be members of the group, and a payment can't exceed what is owed.

## Tech stack

| Layer | Technology |
|---|---|
| Frontend | React 19, React Router, Vite |
| Backend | Node.js 22, Express 5 |
| Database | MongoDB 8 with Mongoose |
| Validation | Zod (request bodies) plus Mongoose schema validation |
| Tests | Vitest, Supertest, mongodb-memory-server |

## Architecture

```
splitmate/
├── server/                     Express API
│   ├── src/
│   │   ├── app.js              Express app: CORS, JSON parsing, routes, error handling
│   │   ├── server.js           Connects to MongoDB and starts the server
│   │   ├── models/             Group, Expense, Settlement (Mongoose)
│   │   ├── routes/groups.js    All /api/groups endpoints
│   │   ├── routes/schemas.js   Zod request schemas
│   │   ├── services/balance.js Pure functions: split, balances, settle-up
│   │   └── middleware/         Body validation, central error handler
│   └── tests/                  Unit tests (balance.test.js), API tests (api.test.js)
├── client/                     React app
│   └── src/
│       ├── api.js              All API calls and error handling in one place
│       ├── pages/              GroupList, GroupDetail
│       └── components/         ExpenseForm, ExpenseList, BalanceTable, SettleUp
└── docs/                       Screenshots, Code0 log
```

### Data model

| Collection | Fields |
|---|---|
| `groups` | `name`, `members: [{ _id, name }]` |
| `expenses` | `group`, `description`, `amountPaise`, `paidBy`, `splitAmong[]`, `date` |
| `settlements` | `group`, `from`, `to`, `amountPaise`, `date` |

**Money is stored as integer paise.** The API accepts rupees (for example `249.50`) and converts them to paise once (`24950`). All later maths is on integers, so floating-point errors like `0.1 + 0.2 = 0.30000000000000004` can't creep in.

When an amount doesn't divide evenly, the leftover paise go one each to the first members. ₹1,250.50 split three ways becomes ₹416.84 + ₹416.83 + ₹416.83, so the shares always add up exactly.

### API

| Method | Path | Purpose |
|---|---|---|
| POST | `/api/groups` | Create a group `{ name, members: [names] }` |
| GET | `/api/groups` | List groups |
| GET | `/api/groups/:id` | Get a group |
| DELETE | `/api/groups/:id` | Delete a group and its expenses and payments |
| POST | `/api/groups/:id/expenses` | Add an expense `{ description, amount, paidBy, splitAmong }` |
| GET | `/api/groups/:id/expenses` | List expenses |
| DELETE | `/api/groups/:id/expenses/:expenseId` | Delete an expense |
| GET | `/api/groups/:id/balances` | Net balance per member |
| GET | `/api/groups/:id/settle-up` | Suggested payments |
| GET | `/api/groups/:id/settlements` | Recorded payments |
| POST | `/api/groups/:id/settlements` | Record a payment `{ from, to, amount }` |

Every error has the same shape, so the frontend can always show a useful message:

```json
{ "error": { "code": "VALIDATION_ERROR", "message": "Request body is invalid",
             "details": [{ "field": "amount", "message": "Amount must be greater than 0" }] } }
```

Error codes include:
- `VALIDATION_ERROR`, `INVALID_ID`, `INVALID_JSON`
- `GROUP_NOT_FOUND`, `EXPENSE_NOT_FOUND`
- `NOT_A_MEMBER`, `NOTHING_OWED`, `OVERPAYMENT`
- `INTERNAL_ERROR` (stack traces are never sent to the client)

### How settle-up works

1. **Net balance per member.** The payer gets `+amount` for an expense, and each person in the split gets `−share`. A recorded payment moves money back the other way. All balances always sum to 0.
2. **Two lists.** Members with a positive balance are creditors, and those with a negative balance are debtors.
3. **Greedy matching.** Repeatedly match the biggest debtor with the biggest creditor for `min(debt, credit)`, until everyone is at 0.

Each step clears at least one person, so there are at most *n − 1* payments. Finding the absolute minimum number of payments is NP-hard (it's related to subset sum). The greedy approach is simple, fast and gives the optimal answer for common cases like one person paying for everyone, so it's a deliberate trade-off.

## Setup and installation

**Requirements:** Node.js 20 or newer, and MongoDB (local, Docker or Atlas).

```bash
git clone https://github.com/RojanFrancis/splitmate.git
cd splitmate

# 1. Start MongoDB (pick one)
docker compose up -d                         # local MongoDB in Docker
# or use MongoDB Atlas and put its connection string in server/.env

# 2. Backend
cd server
cp .env.example .env                         # edit MONGODB_URI if needed
npm install

# 3. Frontend
cd ../client
npm install
```

`server/.env`:

| Variable | Default | Meaning |
|---|---|---|
| `MONGODB_URI` | `mongodb://127.0.0.1:27017/splitmate` | MongoDB connection string |
| `PORT` | `5050` | API port |
| `CLIENT_ORIGIN` | any origin | Allowed CORS origin in production |

## Running the app

In two terminals:

```bash
cd server && npm run dev      # API on http://localhost:5050
cd client && npm run dev      # app on http://localhost:5173
```

In development, Vite forwards `/api` requests to the API. For a separate deployment, build the client with `VITE_API_URL=https://your-api.example.com npm run build`.

## Testing

```bash
cd server && npm test
```

There are 28 tests. They run against an in-memory MongoDB, so no database setup is needed.

- **Unit tests** (`tests/balance.test.js`):
  - equal splits with leftover paise
  - balances always summing to zero
  - payments reducing debt
  - settle-up for 2 to 5 people, with at most *n − 1* payments
- **API tests** (`tests/api.test.js`):
  - the full flow: create group → add expenses → check balances → settle up → record payment → everyone settled
  - rupee-to-paise conversion
  - validation errors (negative amounts, 3 decimals, text amounts, empty description, empty split)
  - a payer from another group
  - malformed ids and JSON
  - 404s
  - deleting a group also deletes its expenses and payments
  - deleting an expense after a partial payment
  - overpayment and paying someone you don't owe

I also tested the main flow by hand in the browser:
- create a group
- an invalid amount (`12.345`) is rejected with a clear message
- add expenses with partial splits
- balances and settle-up update
- mark a payment as paid, until everyone is settled

No console errors appeared.

GitHub Actions runs the server tests and the client lint and build on every push.

![Groups page](docs/screenshots/home.png)

## AI development experience: Code0

I used the [Code0 VS Code extension](https://marketplace.visualstudio.com/items?itemName=frigga.code0) for four tasks, using Claude as its AI provider. I checked every answer against the code, the tests or the running app before keeping it. The full log, including where Code0 was wrong or incomplete, is in [`docs/code0-log.md`](docs/code0-log.md). I also used Claude Code while building the project, and the commits credit it.

| # | Task | How Code0 helped | What I checked myself | Outcome |
|---|---|---|---|---|
| 1 | **Understanding the code:** trace `POST /api/groups/:groupId/expenses` | Walked through router → zod validation → handler → Mongoose model → error handler, with line numbers | Line numbers were right. It missed the 400 for a malformed id, duplicate-member checks, the `details` field on validation errors, and why Express 5 forwards async errors | A clear map of the request path; no code change |
| 2 | **Debugging and refactoring:** the `react(set-state-in-effect)` lint warning in `GroupDetail.jsx` | Rewrote the effect with an `active` cleanup flag so a stale response can't overwrite a newer group, then pulled the duplicated API calls into a `fetchAll` helper | `npm run lint` (0 warnings), `npm run build`, and the group page in the browser. Its explanation only partly matched the rule | Clean lint, no stale updates, one place for loading |
| 3 | **Reviewing the algorithm:** is the greedy settle-up optimal? | Explained why it ends in at most *n − 1* payments and why the true minimum is NP-hard, with a 5-person counterexample (greedy 4 payments, optimal 3) | Ran the counterexample through the real function: same 4 payments. Rejected its claim that the gap is "at most one or two" | No code change; a concrete example for the known limitation |
| 4 | **Testing:** delete an expense after a partial payment | Worked out the expected paise before writing the test; fixed its own misplaced `describe` brackets | Recomputed the numbers by hand and ran the suite (28 pass) | A new regression test, and a documented behaviour |

**What worked well:** Code0 read the relevant files before answering and gave specific line references, which made its claims quick to check. **What needed care:** two of its explanations were confident but incomplete or overstated. Running the code and the tests, not just reading the answer, caught both.

## Known limitations

- **No accounts or login:** anyone with the URL can see and edit every group. Next step: authentication, with groups belonging to users.
- **Equal splits only.** Custom amounts or percentages per person would be the next feature.
- **Members are fixed** once a group is created.
- **Greedy settle-up:** it can sometimes suggest one more payment than the theoretical minimum (see above).
- **INR only,** with no currency conversion.
- **Concurrent payments:** the over-payment check reads balances and then saves, so two "Mark paid" clicks at the same instant could both pass. A MongoDB transaction would close this gap.
- **Deleting an expense keeps payments made against it.** Balances are always computed from the records, so after the delete the payer is shown as owed that money back. A future version could warn before deleting an expense that has payments after it.
- **No real payments:** "Mark paid" only records that a payment happened outside the app.
