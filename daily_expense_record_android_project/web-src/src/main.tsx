import {createRoot} from 'react-dom/client';
import {registerSW} from 'virtual:pwa-register';
import App from './App.tsx';
import './index.css';

// Register Service Worker with auto-update for full Android & iOS offline PWA support
if (
  typeof window !== 'undefined' &&
  (window.location.protocol === 'https:' || window.location.protocol === 'http:')
) {
  registerSW({
    immediate: true,
    onOfflineReady() {
      // App assets precached for offline usage
    },
  });
}

createRoot(document.getElementById('root')!).render(<App />);
