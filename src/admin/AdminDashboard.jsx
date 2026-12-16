import { useState } from 'react';
import TopBar from '../components/TopBar';
import Floor from '../components/Floor';
import History from '../components/History';
import ChangeRequests from '../components/ChangeRequests';
import Reports from './Reports';
import SeatManager from './SeatManager';
import StaffAccounts from './StaffAccounts';
import PaymentQr from './PaymentQr';
import GcashPayments from './GcashPayments';
import { can } from '../utils/auth';

export default function AdminDashboard({ user, onLogout, ...data }) {
  const [view, setView] = useState('floor');
  const pending = (data.requests || []).filter((r) => r.status === 'pending').length;

  // Everything an admin can see.
  const VIEWS = [
    ['floor', 'Floor'],
    ['history', 'Customer history'],
    ['gcash', 'GCash payments'],
    ['reports', 'Daily report'],
    ['approvals', pending ? `Approvals (${pending})` : 'Approvals'],
    ['manage', 'Seats & rooms'],
    ['qr', 'Payment QR'],
    ['staff', 'Staff accounts'],
  ];

  return (
    <div className="app">
      <TopBar user={user} onLogout={onLogout} />
      <nav className="tabs no-print" aria-label="Sections">
        {VIEWS.map(([v, label]) => (
          <button key={v} className={view === v ? 'on' : ''} onClick={() => setView(v)}>{label}</button>
        ))}
      </nav>
      {view === 'floor' && <Floor user={user} {...data} />}
      {view === 'history' && <History sales={data.sales} />}
      {view === 'gcash' && <GcashPayments sales={data.sales} />}
      {view === 'reports' && <Reports sales={data.sales} />}
      {view === 'approvals' && (
        <ChangeRequests
          user={user}
          sales={data.sales}
          setSales={data.setSales}
          requests={data.requests}
          setRequests={data.setRequests}
        />
      )}
      {view === 'manage' && <SeatManager seats={data.seats} setSeats={data.setSeats} now={data.now} />}
      {view === 'qr' && <PaymentQr />}
      {view === 'staff' && can(user, 'staff') && <StaffAccounts user={user} />}
    </div>
  );
}
