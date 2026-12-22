import react from '@astrojs/react';
import { defineConfig } from 'astro/config';

export default defineConfig({
  integrations: [react()],
  devToolbar: { enabled: false },
  // MapLibre is large and only loaded by pages that draw a map.
  vite: { build: { chunkSizeWarningLimit: 1200 }, worker: { format: 'es' } },
});
