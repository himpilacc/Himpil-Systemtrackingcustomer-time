import { useEffect, useRef, useState } from 'react';
import { api, errMsg } from '../api';
import './PaymentQr.css';

const TYPES = ['image/png', 'image/jpeg', 'image/webp'];
const MAX_SIDE = 800; // longest side after shrinking
const MAX_CHARS = 400000; // about 300 KB of picture

const when = (ts) => new Date(ts).toLocaleString('en-PH', { dateStyle: 'medium', timeStyle: 'short' });

// Shrink the picture in the browser so it stays small in the database
const shrink = (file) =>
  new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      const scale = Math.min(1, MAX_SIDE / Math.max(img.width, img.height));
      const c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(img.width * scale));
      c.height = Math.max(1, Math.round(img.height * scale));
      const ctx = c.getContext('2d');
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, c.width, c.height);
      ctx.drawImage(img, 0, 0, c.width, c.height);
      let out = c.toDataURL('image/png');
      if (out.length > MAX_CHARS) out = c.toDataURL('image/jpeg', 0.92);
      if (out.length > MAX_CHARS) reject(new Error('big'));
      else resolve(out);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('unreadable'));
    };
    img.src = url;
  });

export default function PaymentQr() {
  const [active, setActive] = useState(undefined); // undefined = loading, null = none yet
  const [list, setList] = useState([]);
  const [label, setLabel] = useState('');
  const [preview, setPreview] = useState('');
  const [alert, setAlert] = useState(null); // { kind: 'good' | 'bad', text }
  const [busyKey, setBusyKey] = useState(''); // 'read' | 'save' | 'use-<id>' | 'view-<id>'
  const [shown, setShown] = useState({}); // id -> picture of an older QR
  const fileRef = useRef(null);
  const busy = busyKey !== '';

  const load = async () => {
    const [a, l] = await Promise.all([api.get('/payment-qr/active'), api.get('/payment-qrs')]);
    setActive(a.data || null);
    setList(l.data);
  };

  useEffect(() => {
    load().catch((e) => {
      setActive(null);
      setAlert({ kind: 'bad', text: errMsg(e) });
    });
  }, []);

  const bad = (text) => setAlert({ kind: 'bad', text });

  const pick = async (e) => {
    const file = e.target.files?.[0];
    setAlert(null);
    setPreview('');
    if (!file) return;
    if (!TYPES.includes(file.type)) {
      e.target.value = '';
      return bad('Choose a PNG, JPG or WebP picture of the QR.');
    }
    if (file.size > 15 * 1024 * 1024) {
      e.target.value = '';
      return bad('That picture is too large. Choose one under 15 MB.');
    }
    setBusyKey('read');
    try {
      setPreview(await shrink(file));
    } catch (err) {
      e.target.value = '';
      bad(
        err.message === 'big'
          ? 'The picture is still too big after shrinking. Use a plain screenshot of the QR.'
          : 'This picture could not be read. Try another one.'
      );
    } finally {
      setBusyKey('');
    }
  };

  const reset = () => {
    setLabel('');
    setPreview('');
    if (fileRef.current) fileRef.current.value = '';
  };

  const save = async (e) => {
    e.preventDefault();
    if (busy) return;
    const name = label.trim();
    if (!preview) return bad('Choose the QR picture first.');
    if (name.length < 2) return bad('Give the QR a name, like "GCash – Juan", so you can tell it apart later.');
    if (
      active &&
      !window.confirm(
        `Use "${name}" from now on?\n\nCustomers will see this QR at payment. "${active.label}" stays in the history.`
      )
    ) {
      return;
    }
    setBusyKey('save');
    setAlert(null);
    try {
      await api.post('/payment-qrs', { label: name, image: preview });
      await load();
      setShown({});
      reset();
      setAlert({ kind: 'good', text: 'New QR saved. It is now shown to customers.' });
    } catch (err) {
      bad(errMsg(err));
    } finally {
      setBusyKey('');
    }
  };

  const useOld = async (q) => {
    if (busy) return;
    if (!window.confirm(`Go back to "${q.label}"?\n\nCustomers will see this QR at payment.`)) return;
    setBusyKey(`use-${q.id}`);
    setAlert(null);
    try {
      await api.post(`/payment-qrs/${q.id}/activate`);
      await load();
      setAlert({ kind: 'good', text: `"${q.label}" is now shown to customers.` });
    } catch (err) {
      bad(errMsg(err));
    } finally {
      setBusyKey('');
    }
  };

  const toggleView = async (q) => {
    if (busy) return;
    if (shown[q.id]) {
      const { [q.id]: _drop, ...rest } = shown;
      setShown(rest);
      return;
    }
    setBusyKey(`view-${q.id}`);
    setAlert(null);
    try {
      const { data } = await api.get(`/payment-qrs/${q.id}`);
      setShown({ ...shown, [q.id]: data.image });
    } catch (err) {
      bad(errMsg(err));
    } finally {
      setBusyKey('');
    }
  };

  const Spin = ({ on, text, children }) => (on ? <><span className="pq-spin" />{text}</> : children);

  return (
    <section className="pq">
      <h2>Payment QR</h2>

      {alert && <div role="alert" className={`pq-alert ${alert.kind}`}>{alert.text}</div>}

      <h3>In use now</h3>
      <div className="pq-card">
        {active === undefined && <p className="pq-empty">Loading…</p>}
        {active === null && (
          <p className="pq-empty">No QR yet. Customers who pay by GCash will not see a QR until you add one below.</p>
        )}
        {active && (
          <div className="pq-current">
            <img src={active.image} alt={`GCash QR: ${active.label}`} />
            <div className="pq-who">
              <strong>{active.label}</strong>
              <span>Added by {active.uploadedBy ?? 'unknown'} on {when(active.createdAt)}</span>
            </div>
            <span className="pq-tag good">In use</span>
          </div>
        )}
      </div>

      <h3>{active ? 'Change the QR' : 'Add the QR'}</h3>
      <form className="pq-card" onSubmit={save} noValidate>
        <div className="pq-grid">
          <label>
            Name
            <input
              value={label} maxLength={60} disabled={busy}
              placeholder="GCash – Juan"
              onChange={(e) => { setLabel(e.target.value); setAlert(null); }}
            />
          </label>
          <label>
            QR picture
            <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp" disabled={busy} onChange={pick} />
          </label>
        </div>

        {busyKey === 'read' && <p className="pq-empty"><span className="pq-spin" />Reading the picture…</p>}
        {preview && (
          <div className="pq-preview">
            <img src={preview} alt="New QR preview" />
            <p className="pq-empty">Preview. Before saving, scan it with your own phone to make sure it pays the right account.</p>
          </div>
        )}

        <button type="submit" className="pq-btn solid pq-full" disabled={busy}>
          <Spin on={busyKey === 'save'} text="Saving…">Save and use this QR</Spin>
        </button>
      </form>

      <h3>QR history ({list.length})</h3>
      {list.length === 0 && <p className="pq-empty">No QR saved yet.</p>}
      {list.map((q) => (
        <div key={q.id} className="pq-card">
          <div className="pq-row">
            <div className="pq-who">
              <strong>{q.label}</strong>
              <span>Added by {q.uploadedBy ?? 'unknown'} on {when(q.createdAt)}</span>
              <span>Shown for {q.payments} GCash payment{q.payments === 1 ? '' : 's'}</span>
            </div>
            <span className={`pq-tag${q.isActive ? ' good' : ''}`}>{q.isActive ? 'In use' : 'Earlier'}</span>
          </div>
          <div className="pq-actions">
            <button type="button" className="pq-btn" disabled={busy} onClick={() => toggleView(q)}>
              <Spin on={busyKey === `view-${q.id}`} text="Loading…">{shown[q.id] ? 'Hide' : 'View'}</Spin>
            </button>
            {!q.isActive && (
              <button type="button" className="pq-btn solid" disabled={busy} onClick={() => useOld(q)}>
                <Spin on={busyKey === `use-${q.id}`} text="Switching…">Use this QR again</Spin>
              </button>
            )}
          </div>
          {shown[q.id] && (
            <div className="pq-preview">
              <img src={shown[q.id]} alt={`QR: ${q.label}`} />
            </div>
          )}
        </div>
      ))}
    </section>
  );
}
