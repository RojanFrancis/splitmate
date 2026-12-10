const mongoose = require('mongoose');

const expenseSchema = new mongoose.Schema(
  {
    group: { type: mongoose.Schema.Types.ObjectId, ref: 'Group', required: true, index: true },
    description: { type: String, required: true, trim: true, maxlength: 100 },
    // Money is stored in integer paise to avoid floating-point rounding errors.
    amountPaise: {
      type: Number,
      required: true,
      min: 1,
      validate: { validator: Number.isInteger, message: 'amountPaise must be an integer' },
    },
    paidBy: { type: mongoose.Schema.Types.ObjectId, required: true },
    splitAmong: {
      type: [mongoose.Schema.Types.ObjectId],
      validate: { validator: (ids) => ids.length >= 1, message: 'Split among at least one member' },
    },
    date: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Expense', expenseSchema);
