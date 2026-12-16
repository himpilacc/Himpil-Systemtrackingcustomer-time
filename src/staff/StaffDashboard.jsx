import { useState } from 'react';
import TopBar from '../components/TopBar';
import Floor from '../components/Floor';
import History from '../components/History';
import ChangeRequests from '../components/ChangeRequests';

// Everything a staff member can see. Staff have no access to reports, rates or seat setup.
const VIEWS = [['floor', 'Floor'], ['history', 'Customer history'], ['requests', 'Change requests']];

export default function StaffDashboard({ user, onLogout, ...data }) {
  const [view, setView] = useState('floor');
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
      {view === 'requests' && (
        <ChangeRequests
          user={user}
          sales={data.sales}
          setSales={data.setSales}
          requests={data.requests}
          setRequests={data.setRequests}
        />
      )}
    </div>
  );
}