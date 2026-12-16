import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
)

import { initTheme } from './utils/theme';
initTheme();

import './utils/seat-dark.css';

import './utils/dark-palette.css';
