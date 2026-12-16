import { useState, useEffect, useCallback } from 'react';
import { useNow, saveRates } from './utils/common';
import { ensureSeed, restoreSession, logout } from './utils/auth';
import useIdleLogout from './utils/useIdleLogout';
import { api, mapSeat, mapRates, fetchRecords } from './api';
import Login from './components/Login';
import AdminDashboard from './admin/AdminDashboard';
import StaffDashboard from './staff/StaffDashboard';
import './App.css';

export default function App() {
  const now = useNow();
  const [seats, setSeats] = useState([]);
  const [sales, setSales] = useState([]);
  const [requests, setRequests] = useState([]);
  const [user, setUser] = useState(null);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState('');

  // Startup: seed + restore session. Always set ready=true so the page never stays blank.
  useEffect(() => {
    let cancelled = false;

    (async () => {
      try {
        await ensureSeed();
      } catch (e) {
        console.error('ensureSeed failed:', e);
        if (!cancelled) setError('Cannot reach the server');
      }

      try {
        if (!cancelled) setUser(restoreSession());
      } catch (e) {
        console.error('restoreSession failed:', e);
        if (!cancelled) setUser(null);
      }

      if (!cancelled) setReady(true);
    })();

    return () => { cancelled = true; };
  }, []);

  const handleLogout = useCallback(() => {
    logout();
    setUser(null);
    setSeats([]);
    setSales([]);
    setRequests([]);
  }, []);

  useIdleLogout(!!user, handleLogout);

  const load = useCallback(async () => {
    try {
      const [s, r] = await Promise.all([api.get('/seats'), api.get('/rates')]);
      saveRates(mapRates(r.data));
      setSeats(s.data.map(mapSeat));
      setError('');
    } catch (e) {
      console.error('load failed:', e);
      if (e.response?.status === 401) handleLogout();
      else setError(e.request ? 'Cannot reach the server' : 'Something went wrong');
    }
  }, [handleLogout]);

  const loadRecords = useCallback(async () => {
    try {
      const data = await fetchRecords();
      setSales(data.sales);
      setRequests(data.requests);
    } catch (e) {
      console.error('records failed:', e);
      if (e.response?.status === 401) handleLogout();
    }
  }, [handleLogout]);

  useEffect(() => {
    if (!user) return;
    load();
    loadRecords();
    const t = setInterval(load, 10000);
    const u = setInterval(loadRecords, 30000);
    return () => { clearInterval(t); clearInterval(u); };
  }, [user, load, loadRecords]);

  if (!ready) return <p style={{ padding: 16 }}>Loading...</p>;

  if (!user) {
    return (
      <>
        {error && <p className="error" style={{ margin: 8 }}>{error}</p>}
        <Login onLogin={setUser} />
      </>
    );
  }

  const props = {
    user,
    now,
    seats,
    setSeats,
    sales,
    setSales,
    requests,
    setRequests,
    onLogout: handleLogout,
    reload: load,
  };

  return (
    <>
      {error && <p className="error" style={{ margin: 8 }}>{error}</p>}
      {user.role === 'admin' ? <AdminDashboard {...props} /> : <StaffDashboard {...props} />}
    </>
  );
}
