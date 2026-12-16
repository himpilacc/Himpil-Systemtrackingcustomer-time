import { useState, useEffect } from 'react';
import { listUsers, addUser, updateUser } from '../utils/auth';
import PasswordInput from '../components/PasswordInput';
import './StaffAccounts.css';

const EMPTY = { name: '', email: '', password: '', role: 'staff' };

export default function StaffAccounts({ user }) {
  const [users, setUsers] = useState([]);
  const [form, setForm] = useState(EMPTY);
  const [editing, setEditing] = useState(null);
  const [error, setError] = useState('');
  const [msg, setMsg] = useState('');

  useEffect(() => {
    listUsers().then(setUsers).catch((e) => setError(e.message));
  }, []);

  const run = async (fn, done) => {
    try {
      setError('');
      setMsg('');
      await fn();
      setUsers(await listUsers());
      setMsg(done);
      return true;
    } catch (e) {
      setError(e.message);
      return false;
    }
  };

  const add = async (e) => {
    e.preventDefault();
    if (await run(() => addUser(form), 'Account added.')) setForm(EMPTY);
  };

  const startEdit = (u) => {
    setError('');
    setMsg('');
    setEditing({ id: u.id, name: u.name, email: u.email, role: u.role, password: '', current: '', oldEmail: u.email });
  };

  const saveEdit = async (e) => {
    e.preventDefault();
    const changes = { name: editing.name, email: editing.email, role: editing.role };
    if (editing.password) changes.password = editing.password;
    if (editing.current) changes.current_password = editing.current;
    if (await run(() => updateUser(editing.id, changes), 'Changes saved.')) setEditing(null);
  };

  const set = (key) => (e) => setEditing({ ...editing, [key]: e.target.value });

  return (
    <section className="acc">
      <h2>Staff accounts</h2>
      {error && <p className="acc-alert bad" role="alert">{error}</p>}
      {msg && <p className="acc-alert good" role="status">{msg}</p>}

      <form className="acc-card acc-grid" onSubmit={add}>
        <label>Full name
          <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
        </label>
        <label>Email
          <input type="email" autoComplete="off" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} required />
        </label>
        <label>Password (8+ characters)
          <PasswordInput autoComplete="new-password" minLength={8} value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} required />
        </label>
        <label>Role
          <select value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })}>
            <option value="staff">Staff</option>
            <option value="admin">Admin</option>
          </select>
        </label>
        <button className="acc-btn solid" type="submit">Add account</button>
      </form>

      {users.map((u) => {
        const isMe = u.id === user.id;

        if (editing?.id === u.id) {
          const changesLogin = editing.password || editing.email !== editing.oldEmail;
          return (
            <form key={u.id} className="acc-card acc-grid" onSubmit={saveEdit}>
              <label>Full name
                <input value={editing.name} onChange={set('name')} required />
              </label>
              <label>Email
                <input type="email" value={editing.email} onChange={set('email')} required />
              </label>
              <label>New password (leave blank to keep)
                <PasswordInput autoComplete="new-password" minLength={8} value={editing.password} onChange={set('password')} />
              </label>
              <label>Role
                <select value={editing.role} disabled={isMe} onChange={set('role')}>
                  <option value="staff">Staff</option>
                  <option value="admin">Admin</option>
                </select>
              </label>
              {isMe && changesLogin && (
                <label>Your current password
                  <PasswordInput autoComplete="current-password" value={editing.current} onChange={set('current')} required />
                </label>
              )}
              <div className="acc-actions">
                <button className="acc-btn solid" type="submit">Save</button>
                <button className="acc-btn" type="button" onClick={() => { setEditing(null); setError(''); }}>Cancel</button>
              </div>
            </form>
          );
        }

        return (
          <div key={u.id} className="acc-card acc-row">
            <div className="acc-who">
              <strong>{u.name}{isMe ? ' (you)' : ''}</strong>
              <span>{u.email}</span>
            </div>
            <span className="acc-tag">{u.role === 'admin' ? 'Admin' : 'Staff'}</span>
            <span className={`acc-tag ${u.disabled ? 'bad' : 'good'}`}>{u.disabled ? 'Disabled' : 'Active'}</span>
            <div className="acc-actions">
              <button className="acc-btn" onClick={() => startEdit(u)}>Edit</button>
              {!isMe && (
                <button className="acc-btn" onClick={() => run(() => updateUser(u.id, { disabled: !u.disabled }), 'Changes saved.')}>
                  {u.disabled ? 'Enable' : 'Disable'}
                </button>
              )}
            </div>
          </div>
        );
      })}
    </section>
  );
}
