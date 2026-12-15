import type { Plugin } from 'vite';
import { defineConfig } from 'vitest/config';
import preact from '@preact/preset-vite';
import { fileURLToPath } from 'node:url';

const r = (p: string) => fileURLToPath(new URL(p, import.meta.url));

/** Serves /api/market/* in `vite dev` and `vite preview` with the same handler Vercel runs in production. */
function marketApiPlugin(): Plugin {
  const mount = (server: { middlewares: { use: (fn: (req: any, res: any, next: () => void) => void) => void } }) => {
    server.middlewares.use(async (req, res, next) => {
      const url: string = req.url ?? '';
      if (!url.startsWith('/api/market')) return next();
      try {
        const mod = await import('./server/market/handler.js');
        const request = new Request(`http://localhost${url}`, { method: req.method ?? 'GET' });
        const response: Response = await mod.handleMarketRequest(request, process.env as Record<string, string | undefined>);
        res.statusCode = response.status;
        response.headers.forEach((v, k) => res.setHeader(k, v));
        res.end(await response.text());
      } catch (err) {
        res.statusCode = 500;
        res.setHeader('content-type', 'application/json');
        res.end(JSON.stringify({ error: String(err) }));
      }
    });
  };
  return { name: 'powered-land-market-api', configureServer: mount, configurePreviewServer: mount };
}

export default defineConfig({
  // Relative asset paths so the same build works at a domain root and under a sub-path (GitHub Pages).
  base: './',
  plugins: [preact(), marketApiPlugin()],
  resolve: {
    alias: { '@': r('./src'), '@data': r('./data'), '@server': r('./server') },
  },
  build: { target: 'es2022', sourcemap: true, chunkSizeWarningLimit: 900 },
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
    setupFiles: ['tests/setup.ts'],
  },
});
