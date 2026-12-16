import { useState, useEffect } from 'react';
import { listUsers, addUser, updateUser } from '../utils/auth';

const EMPTY = { name: '', email: '', password: '', role: 'staff' };

export default function StaffAccounts({ user }) {
  const [users, setUsers] = useState([]);
  const [form, setForm] = useState(EMPTY);
  const [editing, setEditing] = useState(null); // { id, name, role, password }
  const [error, setError] = useState('');

  useEffect(() => {
    listUsers().then(setUsers).catch((e) => setError(e.message));
  }, []);

  const run = async (fn) => {
    try {
      setError('');
      await fn();
      setUsers(await listUsers());
      return true;
    } catch (e) {
      setError(e.message);
      return false;
    }
  };

  const add = async (e) => {
    e.preventDefault();
    if (await run(() => addUser(form))) setForm(EMPTY);
  };

  const saveEdit = async () => {
    const changes = { name: editing.name, role: editing.role };
    if (editing.password) changes.password = editing.password; // blank = keep current password
    if (await run(() => updateUser(editing.id, changes))) setEditing(null);
  };

  return (
    <section>
      <h2>Staff accounts</h2>
      {error && <p role="alert" style={{ color: 'crimson' }}>{error}</p>}

      <form onSubmit={add} style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 16 }}>
        <input placeholder="Full name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
        <input type="email" placeholder="Email" autoComplete="off" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
        <input
          type="password" autoComplete="new-password" placeholder="Password (8+ characters)"
          value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })}
        />
        <select value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })}>
          <option value="staff">Staff</option>
          <option value="admin">Admin</option>
        </select>
        <button className="primary" type="submit">Add account</button>
      </form>

      <table>
        <thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Status</th><th /></tr></thead>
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
                        type="password" autoComplete="new-password" placeholder="New password (optional)"
                        value={editing.password} onChange={(e) => setEditing({ ...editing, password: e.target.value })}
                      />
                    </>
                  ) : (
                    <>{u.name}{isMe ? ' (you)' : ''}</>
                  )}
                </td>
                <td>{u.email}</td>
                <td>
                  {isEditing ? (
                    <select value={editing.role} disabled={isMe} onChange={(e) => setEditing({ ...editing, role: e.target.value })}>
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
                      <button onClick={() => { setEditing({ id: u.id, name: u.name, role: u.role, password: '' }); setError(''); }}>
                        Edit
                      </button>
                      <button disabled={isMe} onClick={() => run(() => updateUser(u.id, { disabled: !u.disabled }))}>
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
