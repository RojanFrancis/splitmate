import { useState } from 'react';
import { api } from '../api.js';

const AMOUNT_PATTERN = /^\d+(\.\d{1,2})?$/;

export default function ExpenseForm({ group, onAdded }) {
  const allIds = group.members.map((m) => m._id);
  const [description, setDescription] = useState('');
  const [amount, setAmount] = useState('');
  const [paidBy, setPaidBy] = useState(allIds[0]);
  const [splitAmong, setSplitAmong] = useState(allIds);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const toggle = (id) => setSplitAmong((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));

  // Client-side checks give quick feedback; the server validates again.
  function validate() {
    if (!description.trim()) return 'Add a short description.';
    if (!AMOUNT_PATTERN.test(amount.trim())) return 'Enter an amount like 250 or 249.50.';
    if (Number(amount) <= 0) return 'Amount must be more than 0.';
    if (splitAmong.length === 0) return 'Pick at least one person to split with.';
    return '';
  }

  async function handleSubmit(e) {
    e.preventDefault();
    const problem = validate();
    if (problem) return setError(problem);

    setSaving(true);
    setError('');
    try {
      // Keep the split in the same order as the member list.
      const split = allIds.filter((id) => splitAmong.includes(id));
      await api.addExpense(group._id, { description: description.trim(), amount: Number(amount), paidBy, splitAmong: split });
      setDescription('');
      setAmount('');
      setSplitAmong(allIds);
      await onAdded();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="card">
      <h2>Add expense</h2>
      <form onSubmit={handleSubmit} className="form">
        <label>
          Description
          <input value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Groceries" maxLength={100} />
        </label>
        <div className="row">
          <label className="grow">
            Amount (₹)
            <input value={amount} onChange={(e) => setAmount(e.target.value)} inputMode="decimal" placeholder="0.00" />
          </label>
          <label className="grow">
            Paid by
            <select value={paidBy} onChange={(e) => setPaidBy(e.target.value)}>
              {group.members.map((m) => (
                <option key={m._id} value={m._id}>{m.name}</option>
              ))}
            </select>
          </label>
        </div>
        <fieldset>
          <legend>Split equally among</legend>
          <div className="chips">
            {group.members.map((m) => (
              <label key={m._id} className={`chip ${splitAmong.includes(m._id) ? 'on' : ''}`}>
                <input type="checkbox" checked={splitAmong.includes(m._id)} onChange={() => toggle(m._id)} />
                {m.name}
              </label>
            ))}
          </div>
        </fieldset>
        {error && <p className="error">{error}</p>}
        <button type="submit" disabled={saving}>{saving ? 'Adding…' : 'Add expense'}</button>
      </form>
    </section>
  );
}
