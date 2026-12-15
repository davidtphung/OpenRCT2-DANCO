// Copyright (c) 2026 David T Phung (NLT143 RESEARCH). All rights reserved.
// Powered Land Tycoon: browser entry point.

import { render } from 'preact';
import { App } from './ui/app';
import '@fontsource-variable/plus-jakarta-sans';
import './ui/styles.css';
import { preloadRenderedScenery, preloadRenderedSprites } from './render/sprites';
import { autoStartMusic } from './game/audio';
import { trackErrors } from './platform/telemetry';

const scale = Number(localStorage.getItem('plt.uiScale') ?? '1');
if (scale > 0) document.documentElement.style.setProperty('--ui', String(scale));
render(<App />, document.getElementById('app')!);
// High-detail building sprites (rendered in Blender) load in the background; the game starts with
// the procedural drawings and swaps each building in as soon as its image arrives.
void preloadRenderedSprites();
void preloadRenderedScenery();
// The soundtrack plays from the start (after the first click if the browser requires one).
autoStartMusic();
trackErrors();

// Installable and playable offline: register the service worker on real deployments
// (not in dev, where it would cache stale modules, and not inside the desktop app).
if (import.meta.env.PROD && 'serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
  window.addEventListener('load', () => {
    // When a new release's worker takes over a page that an older one was serving, reload once
    // so the player runs the new version straight away.
    const hadController = !!navigator.serviceWorker.controller;
    let reloaded = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (hadController && !reloaded) {
        reloaded = true;
        location.reload();
      }
    });
    navigator.serviceWorker
      .register('./sw.js', { updateViaCache: 'none' })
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
