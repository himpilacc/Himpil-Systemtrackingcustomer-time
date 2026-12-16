import { useState } from 'react';
import { listUsers, addUser, updateUser } from '../utils/auth';

export default function StaffAccounts({ user }) {
  const [users, setUsers] = useState(listUsers);
  const [form, setForm] = useState({ name: '', pin: '', role: 'staff' });
  const [editing, setEditing] = useState(null); // { id, name, role, pin }
  const [error, setError] = useState('');

  const run = async (fn) => {
    try {
      setError('');
      await fn();
      setUsers(listUsers());
      return true;
    } catch (e) {
      setError(e.message);
      return false;
    }
  };

  const add = async (e) => {
    e.preventDefault();
    if (await run(() => addUser(form))) setForm({ name: '', pin: '', role: 'staff' });
  };

  const saveEdit = async () => {
    const changes = { name: editing.name, role: editing.role };
    if (editing.pin) changes.pin = editing.pin; // blank = keep current PIN
    if (await run(() => updateUser(editing.id, changes, user.id))) setEditing(null);
  };

  return (
    <section>
      <h2>Staff accounts</h2>
      {error && <p role="alert" style={{ color: 'crimson' }}>{error}</p>}

      <form onSubmit={add} style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 16 }}>
        <input placeholder="Full name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
        <input
          type="password" inputMode="numeric" placeholder="PIN (4-8 digits)"
          value={form.pin} onChange={(e) => setForm({ ...form, pin: e.target.value })}
        />
        <select value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })}>
          <option value="staff">Staff</option>
          <option value="admin">Admin</option>
        </select>
        <button className="primary" type="submit">Add account</button>
      </form>

      <table>
        <thead><tr><th>Name</th><th>Role</th><th>Status</th><th /></tr></thead>
        <tbody>
          {users.map((u) => {
            const isMe = u.id === user.id;
            const isEditing = editing?.id === u.id;
            return (
              <tr key={u.id}>
                <td>
                  {isEditing ? (
                    <>
                      <input value={editing.name} onChange={(e) => setEditing({ ...editing, name: e.target.value })} />
                      <input
                        type="password" inputMode="numeric" placeholder="New PIN (optional)"
                        value={editing.pin} onChange={(e) => setEditing({ ...editing, pin: e.target.value })}
                      />
                    </>
                  ) : (
                    <>{u.name}{isMe ? ' (you)' : ''}</>
                  )}
                </td>
                <td>
                  {isEditing ? (
                    <select
                      value={editing.role} disabled={isMe}
                      onChange={(e) => setEditing({ ...editing, role: e.target.value })}
                    >
                      <option value="staff">Staff</option>
                      <option value="admin">Admin</option>
                    </select>
                  ) : u.role}
                </td>
                <td>{u.disabled ? 'Disabled' : 'Active'}</td>
                <td>
                  {isEditing ? (
                    <>
                      <button onClick={saveEdit}>Save</button>
                      <button onClick={() => { setEditing(null); setError(''); }}>Cancel</button>
                    </>
                  ) : (
                    <>
                      <button onClick={() => { setEditing({ id: u.id, name: u.name, role: u.role, pin: '' }); setError(''); }}>
                        Edit
                      </button>
                      <button disabled={isMe} onClick={() => run(() => updateUser(u.id, { disabled: !u.disabled }, user.id))}>
                        {u.disabled ? 'Enable' : 'Disable'}
                      </button>
                    </>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </section>
  );
}