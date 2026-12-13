import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './app/App';
import './i18n';
import { createDesktopPlatform } from './platform/electron';
import { desktopBridge } from './platform/electron/bridge';
import { createWebPlatform } from './platform/web';
import { initAnalytics } from './platform/web/analytics';
import './styles/index.css';

// Inside the desktop app the main process offers a bridge; in a browser there is none.
const bridge = desktopBridge();
// Analytics is a web-only, opt-in feature of an instance; the desktop app sends nothing.
if (!bridge) initAnalytics();

const root = document.getElementById('root');
if (!root) throw new Error('Missing #root element');

createRoot(root).render(
  <StrictMode>
    <App platform={bridge ? createDesktopPlatform(bridge) : createWebPlatform()} />
  </StrictMode>,
);
