import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App.tsx';
import './index.css';
import { checkAndApplyAutomaticUpdate } from './lib/forceUpdate';
import { installAndroidNativeSpeechPolyfill } from './lib/audio/androidNativeSpeechPolyfill';

// Habilitar reconocimiento de voz nativo Google en la App Android instalada
installAndroidNativeSpeechPolyfill();

// Ejecutar detector forzoso de actualización de versión
checkAndApplyAutomaticUpdate();

// ── SERVICE WORKER PWA OFFLINE SEGURO (Network-First HTML + Cache-First Assets/Audio) ──
if (
  typeof window !== 'undefined' &&
  'serviceWorker' in navigator &&
  window.location.hostname !== 'localhost' &&
  window.location.hostname !== '127.0.0.1'
) {
  window.addEventListener('load', () => {
    navigator.serviceWorker
      .register('/sw.js', { updateViaCache: 'none' })
      .then((reg) => {
        reg.update().catch(() => {});
      })
      .catch(() => {});
  });
}

createRoot(document.getElementById('root')!).render(
  <BrowserRouter>
    <App />
  </BrowserRouter>,
);

