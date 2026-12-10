// Pure functions for splitting expenses and settling debts.
// All amounts are integer paise. Member ids are strings.

/**
 * Splits an amount equally. Leftover paise (when the amount doesn't divide
 * evenly) go one each to the first members, so the shares always add up
 * to exactly the amount.
 */
function splitEqually(amountPaise, memberIds) {
  if (!Number.isInteger(amountPaise) || amountPaise <= 0) {
    throw new Error('amountPaise must be a positive integer');
  }
  if (memberIds.length === 0) throw new Error('Cannot split among zero members');

  const base = Math.floor(amountPaise / memberIds.length);
  const remainder = amountPaise % memberIds.length;
  const shares = new Map();
  memberIds.forEach((id, i) => shares.set(id, base + (i < remainder ? 1 : 0)));
  return shares;
}

/**
 * Net balance per member: positive means others owe them,
 * negative means they owe others. The balances always sum to 0.
 */
function computeBalances(memberIds, expenses, settlements = []) {
  const balances = new Map(memberIds.map((id) => [id, 0]));
  const add = (id, delta) => {
    if (!balances.has(id)) throw new Error(`Unknown member ${id}`);
    balances.set(id, balances.get(id) + delta);
  };

  for (const e of expenses) {
    add(e.paidBy, e.amountPaise);
    for (const [id, share] of splitEqually(e.amountPaise, e.splitAmong)) add(id, -share);
  }
  // A settlement is money paid back: the payer's debt goes down,
  // and the receiver is owed less.
  for (const s of settlements) {
    add(s.from, s.amountPaise);
    add(s.to, -s.amountPaise);
  }
  return balances;
}

/**
 * Greedy settle-up: repeatedly match the biggest debtor with the biggest
 * creditor. Produces at most n-1 payments. Finding the true minimum number
 * of payments is NP-hard, so this is a good, simple approximation.
 */
function minimizeSettlements(balances) {
  const creditors = [];
  const debtors = [];
  for (const [id, amount] of balances) {
    if (amount > 0) creditors.push({ id, amount });
    else if (amount < 0) debtors.push({ id, amount: -amount });
  }
  const byAmountDesc = (a, b) => b.amount - a.amount;

  const payments = [];
  while (creditors.length && debtors.length) {
    creditors.sort(byAmountDesc);
    debtors.sort(byAmountDesc);
    const creditor = creditors[0];
    const debtor = debtors[0];
    const amount = Math.min(creditor.amount, debtor.amount);

    payments.push({ from: debtor.id, to: creditor.id, amountPaise: amount });
    creditor.amount -= amount;
    debtor.amount -= amount;
    if (creditor.amount === 0) creditors.shift();
    if (debtor.amount === 0) debtors.shift();
  }
  return payments;
}

module.exports = { splitEqually, computeBalances, minimizeSettlements };
