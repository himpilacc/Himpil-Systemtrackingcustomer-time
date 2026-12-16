import { api, saveToken, clearToken, hasToken, errMsg } from '../api';

const USER_KEY = 'himpil.user';
const ACTIVE_KEY = 'himpil.lastActive';
export const SESSION_MINUTES = 15;

export const PERMISSIONS = {
  admin: ['floor', 'history', 'reports', 'rates', 'staff', 'approve'],
  staff: ['floor', 'history'],
};
export const can = (user, perm) => !!user && (PERMISSIONS[user.role] || []).includes(perm);

export async function ensureSeed() {}

export async function login(email, password) {
  try {
    const { data } = await api.post('/login', { email, password });
    saveToken(data.token);
    localStorage.setItem(USER_KEY, JSON.stringify(data.user));
    localStorage.setItem(ACTIVE_KEY, String(Date.now()));
    return { user: data.user };
  } catch (e) {
    return { error: errMsg(e) };
  }
}

export function restoreSession() {
  try {
    const last = Number(localStorage.getItem(ACTIVE_KEY) || 0);
    const user = JSON.parse(localStorage.getItem(USER_KEY));
    if (!hasToken() || !user || Date.now() - last > SESSION_MINUTES * 60000) { logout(); return null; }
    return user;
  } catch { logout(); return null; }
}

export const touchSession = () => {
  if (hasToken()) localStorage.setItem(ACTIVE_KEY, String(Date.now()));
};

export function logout() {
  clearToken();
  localStorage.removeItem(USER_KEY);
  localStorage.removeItem(ACTIVE_KEY);
}

// Staff accounts are not connected to the server yet
export const listUsers = () => [];
export async function addUser() { throw new Error('Staff accounts are not connected to the server yet.'); }
export async function updateUser() { throw new Error('Staff accounts are not connected to the server yet.'); }