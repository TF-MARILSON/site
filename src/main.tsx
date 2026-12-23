import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { applyThemeToDocument, loadSavedTheme } from './lib/theme';
import './index.css';

applyThemeToDocument(loadSavedTheme());

createRoot(document.getElementById('root')!).render(<App />);

if ('serviceWorker' in navigator && window.location.protocol === 'https:') {
  if (import.meta.env.PROD) {
    window.addEventListener('load', () => {
      void navigator.serviceWorker.register('/sw.js').catch(() => {
        // Service worker registration is non-blocking
      });
    });
  } else {
    void navigator.serviceWorker
      .getRegistrations()
      .then((regs) => Promise.all(regs.map((r) => r.unregister())))
      .catch(() => {});
    if ('caches' in window) {
      void caches
        .keys()
        .then((keys) =>
          Promise.all(
            keys.filter((k) => k.startsWith('anistream-shell-')).map((k) => caches.delete(k))
          )
        )
        .catch(() => {});
    }
  }
}
