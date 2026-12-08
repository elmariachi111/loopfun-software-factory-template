import react from '@vitejs/plugin-react';
import { msw } from 'msw/vite';
import { defineConfig } from 'vite';

export default defineConfig({
  // `worker-only` serves the MSW service worker in dev and emits it into builds,
  // so `vite preview` (used by the e2e tests) runs against the same mock API.
  plugins: [react(), msw({ mode: 'worker-only' })],
  build: { target: 'es2023' },
});
