import '@fontsource-variable/inter';
import '@mantine/core/styles.css';
import '@mantine/notifications/styles.css';
import './app.css';

import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { MantineProvider } from '@mantine/core';
import { Notifications } from '@mantine/notifications';
import { HashRouter } from 'react-router-dom';
import { theme } from './theme';
import { App } from './App';
import { ensureServiceWorker, installStreamBridge } from './lib/stream';
import { startSync } from './lib/sync';
import { startTabLock } from './lib/tabLock';

// Antes de tudo: vê se outra aba do Learngram já está usando o Telegram.
startTabLock();
installStreamBridge();
ensureServiceWorker();
startSync();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <MantineProvider theme={theme} defaultColorScheme="dark">
      <Notifications position="top-right" />
      <HashRouter>
        <App />
      </HashRouter>
    </MantineProvider>
  </StrictMode>,
);
