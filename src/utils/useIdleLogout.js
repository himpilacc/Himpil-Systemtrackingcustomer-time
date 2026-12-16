import { useEffect } from 'react';
import { SESSION_MINUTES, touchSession } from './auth';

export default function useIdleLogout(active, onTimeout) {
  useEffect(() => {
    if (!active) return;
    let timer;
    const reset = () => {
      touchSession();
      clearTimeout(timer);
      timer = setTimeout(onTimeout, SESSION_MINUTES * 60000);
    };
    const events = ['mousemove', 'keydown', 'click', 'touchstart'];
    events.forEach((e) => window.addEventListener(e, reset));
    reset();
    return () => {
      clearTimeout(timer);
      events.forEach((e) => window.removeEventListener(e, reset));
    };
  }, [active, onTimeout]);
}