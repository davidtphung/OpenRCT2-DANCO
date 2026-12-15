// SPDX-License-Identifier: GPL-3.0-or-later
// Powered Land Tycoon: browser entry point.

import { render } from 'preact';
import { App } from './ui/app';
import './ui/styles.css';

const scale = Number(localStorage.getItem('plt.uiScale') ?? '1');
if (scale > 0) document.documentElement.style.setProperty('--ui', String(scale));
render(<App />, document.getElementById('app')!);

// Installable and playable offline: register the service worker on real deployments
// (not in dev, where it would cache stale modules, and not inside the desktop app).
if (import.meta.env.PROD && 'serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
  window.addEventListener('load', () => {
    navigator.serviceWorker
      .register('./sw.js')
      .then(() => navigator.serviceWorker.ready)
      .then((reg) => {
        // The first visit loaded its files before the worker existed: hand it the list so the
        // very next launch works with no network.
        const urls = performance
          .getEntriesByType('resource')
          .map((e) => e.name)
          .filter((u) => u.startsWith(location.origin) && !u.includes('/api/'));
        reg.active?.postMessage({ type: 'precache', urls: [location.href, ...urls] });
      })
      .catch(() => undefined);
  });
}
