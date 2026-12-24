import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.jsx';
import { installImageProtection } from './protect.js';
import './styles.css';

/* Capas, logomarca e leitor protegidos contra cópia casual
   (arrastar, clique direito, long-press, seleção, salvar/imprimir). */
installImageProtection();

/* Captura o convite de instalação o quanto antes (Android/PC),
   para o banner conseguir mostrar o botão "Instalar aplicativo". */
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  window.__appfacilInstallPrompt = e;
});

/* Service worker do PWA: app instalável, capas em cache e atualização avisada. */
if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', async () => {
    try {
      const reg = await navigator.serviceWorker.register('/sw.js', { scope: '/' });
      const announce = (worker) => {
        if (!worker) return;
        window.__appfacilWaitingSW = worker;
        window.dispatchEvent(new Event('appfacil-pwa-update'));
      };
      // Atualização forçada: procura versão nova ao abrir e ao voltar
      // para a aba; havendo waiting, ativa na hora (recarrega 1 vez).
      reg.update().catch(() => {});
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') reg.update().catch(() => {});
      });
      if (reg.waiting && navigator.serviceWorker.controller) reg.waiting.postMessage({ type: 'SKIP_WAITING' });
      reg.addEventListener('updatefound', () => {
        const worker = reg.installing;
        worker?.addEventListener('statechange', () => {
          if (worker.state === 'installed' && navigator.serviceWorker.controller) worker.postMessage({ type: 'SKIP_WAITING' });
        });
      });
      const hadController = Boolean(navigator.serviceWorker.controller);
      let reloading = false;
      navigator.serviceWorker.addEventListener('controllerchange', () => {
        if (!hadController || reloading) return; // 1ª instalação não recarrega
        reloading = true;
        window.location.reload();
      });
      // Procura versão nova a cada hora com o app aberto.
      setInterval(() => reg.update().catch(() => {}), 60 * 60 * 1000);
    } catch {
      /* sem service worker o site continua funcionando normalmente */
    }
  });
}

createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
