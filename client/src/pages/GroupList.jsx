import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '../api.js';

export default function GroupList() {
  const [groups, setGroups] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [name, setName] = useState('');
  const [members, setMembers] = useState(['', '']);
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);
  const navigate = useNavigate();

  useEffect(() => {
    api
      .listGroups()
      .then(setGroups)
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, []);

  const updateMember = (index, value) => setMembers((m) => m.map((v, i) => (i === index ? value : v)));
  const removeMember = (index) => setMembers((m) => m.filter((_, i) => i !== index));

  async function handleSubmit(e) {
    e.preventDefault();
    const cleaned = members.map((m) => m.trim()).filter(Boolean);
    if (!name.trim()) return setFormError('Give the group a name.');
    if (cleaned.length < 2) return setFormError('Add at least 2 members.');

    setSaving(true);
    setFormError('');
    try {
      const group = await api.createGroup(name.trim(), cleaned);
      navigate(`/groups/${group._id}`);
    } catch (err) {
      setFormError(err.message);
      setSaving(false);
    }
  }

  return (
    <div className="grid-2">
      <section className="card">
        <h2>Your groups</h2>
        {loading && <p className="muted">Loading…</p>}
        {error && <p className="error">{error}</p>}
        {!loading && !error && groups.length === 0 && (
          <p className="empty">No groups yet. Create one for your flat, hostel room or trip.</p>
        )}
        <ul className="group-list">
          {groups.map((g) => (
            <li key={g._id}>
              <Link to={`/groups/${g._id}`}>
                <strong>{g.name}</strong>
                <span className="muted">{g.members.map((m) => m.name).join(', ')}</span>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <section className="card">
        <h2>New group</h2>
        <form onSubmit={handleSubmit} className="form">
          <label>
            Group name
            <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Flat 4B" maxLength={60} />
          </label>
          <fieldset>
            <legend>Members</legend>
            {members.map((m, i) => (
              <div className="row" key={i}>
                <input
                  value={m}
                  onChange={(e) => updateMember(i, e.target.value)}
                  placeholder={`Member ${i + 1}`}
                  maxLength={40}
                  aria-label={`Member ${i + 1}`}
                />
                {members.length > 2 && (
                  <button type="button" className="ghost" onClick={() => removeMember(i)} aria-label="Remove member">
                    ✕
                  </button>
                )}
              </div>
            ))}
            {members.length < 20 && (
              <button type="button" className="ghost" onClick={() => setMembers((m) => [...m, ''])}>
                + Add member
              </button>
            )}
          </fieldset>
          {formError && <p className="error">{formError}</p>}
          <button type="submit" disabled={saving}>
            {saving ? 'Creating…' : 'Create group'}
          </button>
        </form>
      </section>
    </div>
  );
}
