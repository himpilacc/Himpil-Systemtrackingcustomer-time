export default function TopBar({ user, onLogout }) {
  return (
    <header className="top no-print">
      <div><strong>HIMPIL</strong> <span className="sub">Co-Working Space</span></div>
      <div className="who-bar">
        <span className="pill">{user.name}</span>
        <button className="ghost" onClick={onLogout}>Log out</button>
      </div>
    </header>
  );
}