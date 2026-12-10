const express = require('express');
const mongoose = require('mongoose');
const Group = require('../models/Group');
const Expense = require('../models/Expense');
const Settlement = require('../models/Settlement');
const { validateBody } = require('../middleware/validate');
const { HttpError } = require('../middleware/errorHandler');
const { computeBalances, minimizeSettlements } = require('../services/balance');
const { createGroupSchema, createExpenseSchema, createSettlementSchema, toPaise } = require('./schemas');

const router = express.Router();

async function loadGroup(id) {
  if (!mongoose.isValidObjectId(id)) throw new HttpError(400, 'INVALID_ID', 'Invalid group id');
  const group = await Group.findById(id);
  if (!group) throw new HttpError(404, 'GROUP_NOT_FOUND', 'Group not found');
  return group;
}

function assertMembers(group, ids) {
  const missing = ids.filter((id) => !group.hasMember(id));
  if (missing.length) {
    throw new HttpError(400, 'NOT_A_MEMBER', `Not a member of this group: ${missing.join(', ')}`);
  }
}

async function balancesFor(group) {
  const [expenses, settlements] = await Promise.all([
    Expense.find({ group: group._id }).lean(),
    Settlement.find({ group: group._id }).lean(),
  ]);
  const str = (id) => id.toString();
  return computeBalances(
    group.members.map((m) => str(m._id)),
    expenses.map((e) => ({ paidBy: str(e.paidBy), amountPaise: e.amountPaise, splitAmong: e.splitAmong.map(str) })),
    settlements.map((s) => ({ from: str(s.from), to: str(s.to), amountPaise: s.amountPaise }))
  );
}

// ---- Groups ----

router.post('/', validateBody(createGroupSchema), async (req, res) => {
  const group = await Group.create({
    name: req.body.name,
    members: req.body.members.map((name) => ({ name })),
  });
  res.status(201).json(group);
});

router.get('/', async (req, res) => {
  const groups = await Group.find().sort({ createdAt: -1 }).lean();
  res.json(groups);
});

router.get('/:groupId', async (req, res) => {
  res.json(await loadGroup(req.params.groupId));
});

router.delete('/:groupId', async (req, res) => {
  const group = await loadGroup(req.params.groupId);
  await Promise.all([
    Expense.deleteMany({ group: group._id }),
    Settlement.deleteMany({ group: group._id }),
    group.deleteOne(),
  ]);
  res.status(204).end();
});

// ---- Expenses ----

router.post('/:groupId/expenses', validateBody(createExpenseSchema), async (req, res) => {
  const group = await loadGroup(req.params.groupId);
  const { description, amount, paidBy, splitAmong, date } = req.body;
  assertMembers(group, [paidBy, ...splitAmong]);

  const expense = await Expense.create({
    group: group._id,
    description,
    amountPaise: toPaise(amount),
    paidBy,
    splitAmong,
    date,
  });
  res.status(201).json(expense);
});

router.get('/:groupId/expenses', async (req, res) => {
  const group = await loadGroup(req.params.groupId);
  const expenses = await Expense.find({ group: group._id }).sort({ date: -1, createdAt: -1 }).lean();
  res.json(expenses);
});

router.delete('/:groupId/expenses/:expenseId', async (req, res) => {
  const group = await loadGroup(req.params.groupId);
  if (!mongoose.isValidObjectId(req.params.expenseId)) {
    throw new HttpError(400, 'INVALID_ID', 'Invalid expense id');
  }
  const deleted = await Expense.findOneAndDelete({ _id: req.params.expenseId, group: group._id });
  if (!deleted) throw new HttpError(404, 'EXPENSE_NOT_FOUND', 'Expense not found');
  res.status(204).end();
});

// ---- Balances and settling up ----

router.get('/:groupId/balances', async (req, res) => {
  const group = await loadGroup(req.params.groupId);
  const balances = await balancesFor(group);
  res.json(
    group.members.map((m) => ({ memberId: m._id, name: m.name, balancePaise: balances.get(m._id.toString()) }))
  );
});

router.get('/:groupId/settle-up', async (req, res) => {
  const group = await loadGroup(req.params.groupId);
  const nameOf = new Map(group.members.map((m) => [m._id.toString(), m.name]));
  const payments = minimizeSettlements(await balancesFor(group));
  res.json(payments.map((p) => ({ ...p, fromName: nameOf.get(p.from), toName: nameOf.get(p.to) })));
});

router.get('/:groupId/settlements', async (req, res) => {
  const group = await loadGroup(req.params.groupId);
  res.json(await Settlement.find({ group: group._id }).sort({ date: -1, createdAt: -1 }).lean());
});

router.post('/:groupId/settlements', validateBody(createSettlementSchema), async (req, res) => {
  const group = await loadGroup(req.params.groupId);
  const { from, to, amount } = req.body;
  assertMembers(group, [from, to]);

  // Only allow paying back what is actually owed, so a typo can't flip who owes whom.
  const balances = await balancesFor(group);
  const amountPaise = toPaise(amount);
  const maxPaise = Math.min(-balances.get(from), balances.get(to));
  if (maxPaise <= 0) {
    throw new HttpError(400, 'NOTHING_OWED', 'The payer does not owe the receiver anything');
  }
  if (amountPaise > maxPaise) {
    throw new HttpError(400, 'OVERPAYMENT', `At most ₹${(maxPaise / 100).toFixed(2)} can be settled between these members`);
  }

  const settlement = await Settlement.create({ group: group._id, from, to, amountPaise });
  res.status(201).json(settlement);
});

module.exports = router;
