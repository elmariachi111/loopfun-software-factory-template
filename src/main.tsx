import { setupWorker } from 'msw/browser';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { createHandlers } from './mocks/index.ts';
import { App } from './ui/index.ts';

// The sample app has no backend: an in-browser mock API (src/mocks) answers /api requests.
// Replace this with your real API and delete src/mocks.
await setupWorker(...createHandlers()).start({ onUnhandledFrame: 'bypass', quiet: true });

const root = document.getElementById('root');
if (!root) throw new Error('index.html must contain an element with id="root"');

createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
