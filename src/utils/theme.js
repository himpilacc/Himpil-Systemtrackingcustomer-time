const KEY = 'himpil-theme';

const CSS = `
html[data-theme="dark"] { color-scheme: dark; }
html[data-theme="dark"], html[data-theme="dark"] body { background: #0f1218; color: #e6e8ee; }
html[data-theme="dark"] input, html[data-theme="dark"] select, html[data-theme="dark"] textarea {
  background: #1a1f2a; color: #e6e8ee; border-color: #343c4c;
}
html[data-theme="dark"] table, html[data-theme="dark"] th, html[data-theme="dark"] td { border-color: #2a3142; }
html[data-theme="dark"] th { background: #161b25; }
html[data-theme="dark"] tr:hover td { background: #171d28; }
html[data-theme="dark"] .card, html[data-theme="dark"] .panel, html[data-theme="dark"] .seat,
html[data-theme="dark"] .modal, html[data-theme="dark"] .toolbar, html[data-theme="dark"] .table-wrap {
  background: #161b25; color: #e6e8ee; border-color: #2a3142;
}
html[data-theme="dark"] .theme-toggle { background: #1a1f2a; color: #e6e8ee; border-color: #343c4c; }
.theme-toggle {
  position: fixed; right: 14px; bottom: 14px; z-index: 9999;
  padding: 8px 12px; border-radius: 999px; border: 1px solid #c9ced8;
  background: #ffffff; color: #1d2330; font: 13px system-ui, sans-serif; cursor: pointer;
  box-shadow: 0 2px 8px rgba(0,0,0,.15);
}
`;

function apply(theme) {
  document.documentElement.setAttribute('data-theme', theme);
  const btn = document.getElementById('theme-toggle');
  if (btn) btn.textContent = theme === 'dark' ? 'Light mode' : 'Dark mode';
}

export function initTheme() {
  if (!document.getElementById('theme-style')) {
    const style = document.createElement('style');
    style.id = 'theme-style';
    style.textContent = CSS;
    document.head.appendChild(style);
  }
  if (!document.getElementById('theme-toggle')) {
    const btn = document.createElement('button');
    btn.id = 'theme-toggle';
    btn.className = 'theme-toggle';
    btn.type = 'button';
    btn.onclick = () => {
      const next = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
      localStorage.setItem(KEY, next);
      apply(next);
    };
    document.body.appendChild(btn);
  }
  apply(localStorage.getItem(KEY) === 'dark' ? 'dark' : 'light');
}
