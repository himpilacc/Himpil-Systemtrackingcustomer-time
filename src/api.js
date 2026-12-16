import axios from 'axios';
import { setClockOffset } from './utils/clock';

const KEY = 'himpil_token';

export const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL ?? 'http://127.0.0.1:8000/api',
  headers: { Accept: 'application/json' },
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem(KEY);
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

export const saveToken = (t) => localStorage.setItem(KEY, t);
export const hasToken = () => !!localStorage.getItem(KEY);
export const clearToken = () => localStorage.removeItem(KEY);

export const errMsg = (e) =>
  e.response?.data?.message || (e.request ? 'Cannot reach the server' : 'Something went wrong');

// Learn the server's clock so every timer on this device matches it.
// If the server has no /time route yet, the old offset is kept and nothing breaks.
export const syncClock = async () => {
  try {
    const t0 = Date.now();
    const { data } = await api.get('/time');
    const t1 = Date.now();
    if (typeof data?.now === 'number') setClockOffset(data.now + (t1 - t0) / 2 - t1);
  } catch { /* keep the previous offset */ }
};

// Server seat -> the seat shape the existing screens use
export const mapSeat = (s) => {
  const st = s.open_stay;
  const rv = s.active_reservation;
  return {
    id: String(s.id),
    apiId: s.id,
    name: s.name,
    type: s.type,
    status: st ? 'occupied' : rv ? 'reserved' : 'available',
    session: st
      ? {
          stayId: st.id,
          customer: st.customer_name,
          packageHours: st.package_hours,
          startedAt: Date.parse(st.started_at),
          endedAt: st.ended_at ? Date.parse(st.ended_at) : null,
          state: st.status, // active | ended
          totalCentavos: st.total_centavos,
        }
      : null,
    reservation: rv
      ? {
          id: rv.id,
          customer: rv.customer_name,
          phone: rv.phone ?? '',
          arriveAt: Date.parse(rv.arrive_at),
          createdAt: Date.parse(rv.created_at),
        }
      : null,
  };
};

// Server rate plans -> the RATES shape in common.js
export const mapRates = (plans) =>
  Object.fromEntries(
    plans.map((p) => [
      p.type,
      {
        packages: Object.fromEntries(Object.entries(p.packages).map(([h, v]) => [Number(h), Number(v)])),
        proRataPerHour: Number(p.pro_rata_per_hour),
        overtimePerHour: Number(p.overtime_per_hour),
      },
    ])
  );

// Sales and change requests, shared by every device
export const fetchRecords = async () => {
  const [s, r] = await Promise.all([api.get('/sales'), api.get('/change-requests')]);
  return { sales: s.data, requests: r.data };
};
