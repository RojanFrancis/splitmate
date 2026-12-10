import { useState } from 'react';
import { api } from '../api.js';
import { formatPaise } from '../money.js';

export default function SettleUp({ groupId, payments, settlements, nameOf, onSettled }) {
  const [busy, setBusy] = useState(null);
  const [error, setError] = useState('');

  async function markPaid(p) {
    setBusy(`${p.from}-${p.to}`);
    setError('');
    try {
      await api.addSettlement(groupId, { from: p.from, to: p.to, amount: p.amountPaise / 100 });
      await onSettled();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(null);
    }
  }

  return (
    <section className="card">
      <h2>Settle up</h2>
      <p className="muted small">The fewest payments that clear every balance.</p>
      {error && <p className="error">{error}</p>}
      {payments.length === 0 ? (
        <p className="empty">Everyone is settled. 🎉</p>
      ) : (
        <ul className="payments">
          {payments.map((p) => (
            <li key={`${p.from}-${p.to}`}>
              <span>
                <strong>{p.fromName}</strong> pays <strong>{p.toName}</strong>
              </span>
              <span className="amount">{formatPaise(p.amountPaise)}</span>
              <button onClick={() => markPaid(p)} disabled={busy !== null}>
                {busy === `${p.from}-${p.to}` ? 'Saving…' : 'Mark paid'}
              </button>
            </li>
          ))}
        </ul>
      )}

      {settlements.length > 0 && (
        <>
          <h3>Payments recorded</h3>
          <ul className="history">
            {settlements.map((s) => (
              <li key={s._id} className="muted">
                {nameOf[s.from]} paid {nameOf[s.to]} {formatPaise(s.amountPaise)} on {new Date(s.date).toLocaleDateString('en-IN')}
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
