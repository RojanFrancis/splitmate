import { useState } from 'react';
import { api } from '../api.js';
import { formatPaise } from '../money.js';

export default function ExpenseList({ groupId, expenses, nameOf, onChanged }) {
  const [error, setError] = useState('');

  async function handleDelete(expense) {
    if (!window.confirm(`Delete "${expense.description}"?`)) return;
    try {
      await api.deleteExpense(groupId, expense._id);
      setError('');
      await onChanged();
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <section className="card">
      <h2>Expenses</h2>
      {error && <p className="error">{error}</p>}
      {expenses.length === 0 ? (
        <p className="empty">No expenses yet.</p>
      ) : (
        <ul className="expense-list">
          {expenses.map((e) => (
            <li key={e._id}>
              <div>
                <strong>{e.description}</strong>
                <span className="muted">
                  {nameOf[e.paidBy]} paid · split with {e.splitAmong.map((id) => nameOf[id]).join(', ')} ·{' '}
                  {new Date(e.date).toLocaleDateString('en-IN')}
                </span>
              </div>
              <div className="right">
                <span className="amount">{formatPaise(e.amountPaise)}</span>
                <button className="ghost danger" onClick={() => handleDelete(e)} aria-label={`Delete ${e.description}`}>
                  ✕
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
