const { z } = require('zod');

const objectId = z.string().regex(/^[a-f\d]{24}$/i, 'Must be a valid id');

// The API takes rupees (e.g. 249.5) and the server stores integer paise.
const rupees = z
  .number({ error: 'Amount must be a number' })
  .positive('Amount must be greater than 0')
  .max(10_000_000, 'Amount is too large')
  .refine((v) => Math.abs(v * 100 - Math.round(v * 100)) < 1e-6, 'At most 2 decimal places');

const unique = (values) => new Set(values.map((v) => v.toLowerCase())).size === values.length;

const createGroupSchema = z.object({
  name: z.string().trim().min(1, 'Group name is required').max(60),
  members: z
    .array(z.string().trim().min(1, 'Member name is required').max(40))
    .min(2, 'A group needs at least 2 members')
    .max(20, 'A group can have at most 20 members')
    .refine(unique, 'Member names must be unique'),
});

const createExpenseSchema = z.object({
  description: z.string().trim().min(1, 'Description is required').max(100),
  amount: rupees,
  paidBy: objectId,
  splitAmong: z.array(objectId).min(1, 'Split among at least one member').refine(unique, 'Duplicate members in split'),
  date: z.coerce.date().optional(),
});

const createSettlementSchema = z
  .object({ from: objectId, to: objectId, amount: rupees })
  .refine((s) => s.from !== s.to, { message: 'A member cannot pay themselves', path: ['to'] });

const toPaise = (rupeeAmount) => Math.round(rupeeAmount * 100);

module.exports = { createGroupSchema, createExpenseSchema, createSettlementSchema, toPaise };
