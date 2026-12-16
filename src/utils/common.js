import { useEffect, useState } from 'react';
import { DEFAULT_RATES, calculateBill } from './billing';
import { nowMs } from './clock';
import { syncClock } from '../api';

export const TYPES = { seat: 'Seat', private: 'Private room', meeting: 'Meeting room' };

// Starting rates. After the admin edits them, the saved copy in the browser is used instead.
const DEFAULT_TYPE_RATES = {
  seat: { ...DEFAULT_RATES, proRataPerHour: 50 },
  private: { packages: { 1: 150, 2: 280, 4: 500 }, proRataPerHour: 150, overtimePerHour: 150 },
  meeting: { packages: { 1: 200, 2: 380, 4: 700 }, proRataPerHour: 200, overtimePerHour: 200 },
};

const RATES_KEY = 'himpil.rates';
function loadRates() {
  try {
    const raw = JSON.parse(localStorage.getItem(RATES_KEY));
    if (raw && typeof raw === 'object') return { ...DEFAULT_TYPE_RATES, ...raw };
  } catch { /* ignore */ }
  return { ...DEFAULT_TYPE_RATES };
}

// Kept as one shared object so Panel and info() always read the latest rates.
export const RATES = loadRates();

export function saveRates(next) {
  Object.assign(RATES, next);
  try { localStorage.setItem(RATES_KEY, JSON.stringify(RATES)); } catch { /* ignore */ }
}

// Sample logins. Replace with real accounts when you add a backend.
export const USERS = [
  { role: 'admin', name: 'Admin', pin: '1234' },
  { role: 'staff', name: 'Staff', pin: '0000' },
];

export const LABEL = { available: 'Available', occupied: 'In use', overtime: 'Overtime', reserved: 'Reserved' };

export const dayKey = (ts) => {
  const d = new Date(ts);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

export const clock = (s) =>
  [Math.floor(s / 3600), Math.floor((s % 3600) / 60), s % 60].map((v) => String(v).padStart(2, '0')).join(':');

export function info(seat, now) {
  const s = seat.session;
  if (!s) return { state: seat.status };
  const elapsed = Math.max(0, Math.floor((now - s.startedAt) / 1000));
  const pkgSec = s.packageHours * 3600;
  return {
    state: elapsed > pkgSec ? 'overtime' : 'occupied',
    elapsed,
    pct: Math.min(100, (elapsed / pkgSec) * 100),
    bill: calculateBill({ elapsedSeconds: elapsed, packageHours: s.packageHours, rates: RATES[seat.type] }),
  };
}

const mk = (id, name, type, extra = {}) => ({ id, name, type, status: 'available', session: null, ...extra });
const ago = (min) => Date.now() - min * 60000;

export const makeSeats = () => [
  ...Array.from({ length: 20 }, (_, i) => mk(`S${i + 1}`, `Seat ${i + 1}`, 'seat')).map((s) => {
    if (s.id === 'S3') return { ...s, status: 'occupied', session: { customer: 'Maria D.', packageHours: 1, startedAt: ago(25) } };
    if (s.id === 'S7') return { ...s, status: 'occupied', session: { customer: 'John R.', packageHours: 2, startedAt: ago(140) } };
    if (s.id === 'S12') return { ...s, status: 'reserved' };
    return s;
  }),
  mk('P1', 'Private room 1', 'private', { status: 'occupied', session: { customer: 'Ana L.', packageHours: 2, startedAt: ago(40) } }),
  mk('P2', 'Private room 2', 'private'),
  mk('M1', 'Meeting room', 'meeting'),
];

export function useStored(key, init) {
  const [v, setV] = useState(() => {
    try { const raw = localStorage.getItem(key); if (raw) return JSON.parse(raw); } catch { /* ignore */ }
    return typeof init === 'function' ? init() : init;
  });
  useEffect(() => {
    try { localStorage.setItem(key, JSON.stringify(v)); } catch { /* ignore */ }
  }, [key, v]);
  return [v, setV];
}

// The current time on the SERVER's clock, ticking every second
export function useNow() {
  const [now, setNow] = useState(nowMs());
  useEffect(() => {
    syncClock();
    const sync = setInterval(syncClock, 5 * 60000);
    const t = setInterval(() => setNow(nowMs()), 1000);
    return () => { clearInterval(t); clearInterval(sync); };
  }, []);
  return now;
}
