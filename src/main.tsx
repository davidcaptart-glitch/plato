import { createRoot } from 'react-dom/client';
import App from './App';
import './index.css';

// Si la app sigue abierta tras una actualización, el código que se carga aparte
// (el escáner) ya no existe: se recarga una vez para coger la versión nueva.
window.addEventListener('vite:preloadError', (event) => {
  const last = Number(sessionStorage.getItem('plato:recargado') ?? 0);
  if (Date.now() - last < 30_000) return;
  event.preventDefault();
  sessionStorage.setItem('plato:recargado', String(Date.now()));
  window.location.reload();
});

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch((e) => console.error('Sin modo sin conexión', e));
  });
}

createRoot(document.getElementById('root')!).render(<App />);
