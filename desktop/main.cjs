// Copyright (c) 2026 David T Phung (NLT143 RESEARCH). All rights reserved.
// Desktop shell for Powered Land Tycoon. It serves the same web build that runs in the
// browser from a private app:// origin (module scripts do not load from file://), so
// saves (IndexedDB) and settings persist between launches. There is no backend in the
// desktop app: market data comes from the bundled seed values and is labelled as such.
const { app, BrowserWindow, protocol, net, shell } = require('electron');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const ROOT = path.join(__dirname, 'app');
const SMOKE = process.argv.includes('--smoke');

protocol.registerSchemesAsPrivileged([{ scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } }]);

function resolveFile(requestUrl) {
  const url = new URL(requestUrl);
  let rel = decodeURIComponent(url.pathname);
  if (rel === '/' || rel === '') rel = '/index.html';
  const file = path.normalize(path.join(ROOT, rel));
  // Never serve anything outside the bundled app folder.
  return file.startsWith(ROOT) ? file : null;
}

function createWindow() {
  const win = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 960,
    minHeight: 600,
    backgroundColor: '#14212b',
    title: 'Powered Land Tycoon',
    show: !SMOKE,
    webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: !SMOKE },
  });
  win.setMenuBarVisibility(false);
  // External links open in the user's browser; the app never navigates away from itself.
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:/.test(url)) void shell.openExternal(url);
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (event, url) => {
    if (!url.startsWith('app://game/')) event.preventDefault();
  });
  void win.loadURL('app://game/index.html');
  if (SMOKE) {
    // Self-test used in CI and development: load the page, check it rendered, print a verdict, exit.
    win.webContents.once('did-finish-load', () => {
      setTimeout(async () => {
        try {
          const result = await win.webContents.executeJavaScript(
            "({ title: document.title, hasEmail: !!document.querySelector('#email'), text: document.body.innerText.slice(0, 80) })",
          );
          console.log('SMOKE ' + JSON.stringify(result));
          app.exit(result.title === 'Powered Land Tycoon' && result.hasEmail ? 0 : 1);
        } catch (err) {
          console.log('SMOKE-ERROR ' + String(err));
          app.exit(1);
        }
      }, 2500);
    });
    win.webContents.once('did-fail-load', (_e, code, desc) => {
      console.log('SMOKE-FAIL ' + code + ' ' + desc);
      app.exit(1);
    });
  }
}

// The soundtrack starts with the game, without waiting for a click.
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');

app.whenReady().then(() => {
  protocol.handle('app', (request) => {
    const file = resolveFile(request.url);
    if (!file) return new Response('Not found', { status: 404 });
    return net.fetch(pathToFileURL(file).toString());
  });
  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
