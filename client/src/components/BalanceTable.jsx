import { formatPaise } from '../money.js';

export default function BalanceTable({ balances }) {
  return (
    <section className="card">
      <h2>Balances</h2>
      <table className="balances">
        <tbody>
          {balances.map((b) => (
            <tr key={b.memberId}>
              <td>{b.name}</td>
              <td className={b.balancePaise > 0 ? 'pos' : b.balancePaise < 0 ? 'neg' : 'muted'}>
                {b.balancePaise > 0 && `gets back ${formatPaise(b.balancePaise)}`}
                {b.balancePaise < 0 && `owes ${formatPaise(-b.balancePaise)}`}
                {b.balancePaise === 0 && 'settled'}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
