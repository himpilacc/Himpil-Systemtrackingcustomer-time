import { useState } from 'react';
import { login } from '../utils/auth';
import PasswordInput from './PasswordInput';

export default function Login({ onLogin }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    const res = await login(email.trim(), password);
    setBusy(false);
    if (res.user) onLogin(res.user);
    else { setErr(res.error); setPassword(''); }
  };

  return (
    <div className="login">
      <form className="login-card" onSubmit={submit}>
        <h1>HIMPIL <span className="sub">Co-Working Space</span></h1>
        <label>Email
          <input type="email" value={email} autoFocus
            onChange={(e) => { setEmail(e.target.value); setErr(''); }} />
        </label>
        <label>Password
          <PasswordInput value={password} autoComplete="current-password"
            onChange={(e) => { setPassword(e.target.value); setErr(''); }} />
        </label>
        {err && <p className="error">{err}</p>}
        <button className="primary" type="submit" disabled={busy}>{busy ? 'Logging in…' : 'Log in'}</button>
      </form>
    </div>
  );
}
