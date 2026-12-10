import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api } from '../api.js';
import ExpenseForm from '../components/ExpenseForm.jsx';
import ExpenseList from '../components/ExpenseList.jsx';
import BalanceTable from '../components/BalanceTable.jsx';
import SettleUp from '../components/SettleUp.jsx';

function fetchAll(groupId) {
  return Promise.all([
    api.getGroup(groupId),
    api.listExpenses(groupId),
    api.getBalances(groupId),
    api.getSettleUp(groupId),
    api.listSettlements(groupId),
  ]);
}

export default function GroupDetail() {
  const { groupId } = useParams();
  const navigate = useNavigate();
  const [group, setGroup] = useState(null);
  const [expenses, setExpenses] = useState([]);
  const [balances, setBalances] = useState([]);
  const [payments, setPayments] = useState([]);
  const [settlements, setSettlements] = useState([]);
  const [error, setError] = useState('');

  // Balances and settle-up depend on every expense and settlement,
  // so reload all of them after any change.
  const refresh = useCallback(async () => {
    try {
      const [g, e, b, p, s] = await fetchAll(groupId);
      setGroup(g);
      setExpenses(e);
      setBalances(b);
      setPayments(p);
      setSettlements(s);
      setError('');
    } catch (err) {
      setError(err.message);
    }
  }, [groupId]);

  useEffect(() => {
    let active = true;
    fetchAll(groupId)
      .then(([g, e, b, p, s]) => {
        if (!active) return;
        setGroup(g);
        setExpenses(e);
        setBalances(b);
        setPayments(p);
        setSettlements(s);
        setError('');
      })
      .catch((err) => {
        if (active) setError(err.message);
      });
    return () => { active = false; };
  }, [groupId]);

  async function handleDeleteGroup() {
    if (!window.confirm(`Delete "${group.name}" and all its expenses?`)) return;
    try {
      await api.deleteGroup(groupId);
      navigate('/');
    } catch (err) {
      setError(err.message);
    }
  }

  if (error && !group) {
    return (
      <div className="card">
        <p className="error">{error}</p>
        <Link to="/">← Back to groups</Link>
      </div>
    );
  }
  if (!group) return <p className="muted">Loading…</p>;

  const nameOf = Object.fromEntries(group.members.map((m) => [m._id, m.name]));

  return (
    <>
      <div className="page-head">
        <div>
          <Link to="/" className="muted">← All groups</Link>
          <h1>{group.name}</h1>
          <p className="muted">{group.members.map((m) => m.name).join(' · ')}</p>
        </div>
        <button className="danger ghost" onClick={handleDeleteGroup}>Delete group</button>
      </div>
      {error && <p className="error">{error}</p>}

      <div className="grid-2">
        <div className="stack">
          <ExpenseForm group={group} onAdded={refresh} />
          <ExpenseList groupId={groupId} expenses={expenses} nameOf={nameOf} onChanged={refresh} />
        </div>
        <div className="stack">
          <BalanceTable balances={balances} />
          <SettleUp groupId={groupId} payments={payments} settlements={settlements} nameOf={nameOf} onSettled={refresh} />
        </div>
      </div>
    </>
  );
}
