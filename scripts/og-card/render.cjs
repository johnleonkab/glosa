// Renders scripts/og-card/card.html to public/og.png (1200×630) with Electron's Chromium.
// Run from the repository root: npx --prefix desktop electron scripts/og-card/render.cjs
const { app, BrowserWindow } = require('electron');
const { writeFileSync } = require('node:fs');
const { join } = require('node:path');

app.commandLine.appendSwitch('force-device-scale-factor', '1');
app.dock?.hide();

app.whenReady().then(async () => {
  const win = new BrowserWindow({
    width: 1200,
    height: 630,
    show: false,
    useContentSize: true,
    webPreferences: { offscreen: true },
  });
  await win.loadFile(join(__dirname, 'card.html'));
  await win.webContents.executeJavaScript('document.fonts.ready.then(() => true)');
  await new Promise((resolve) => setTimeout(resolve, 200));
  const image = await win.capturePage({ x: 0, y: 0, width: 1200, height: 630 });
  writeFileSync(join(__dirname, '..', '..', 'public', 'og.png'), image.toPNG());
  app.quit();
});
