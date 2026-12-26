import { readFileSync } from 'node:fs';
import { fileURLToPath, URL } from 'node:url';

import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

const packageJson = JSON.parse(
  readFileSync(new URL('./package.json', import.meta.url), 'utf8'),
) as {
  version: string;
};

const bundleVersion = Number.parseInt(process.env.MURAKEBE_BUNDLE_VERSION ?? '0', 10);

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    {
      // Stamped into dist/ so the APK knows which live web bundle it already
      // ships with and never downgrades to an older downloaded bundle.
      name: 'murakebe-bundle-version',
      generateBundle() {
        this.emitFile({
          type: 'asset',
          fileName: 'bundle-version.json',
          source: `${JSON.stringify({
            bundleVersion: Number.isFinite(bundleVersion) && bundleVersion > 0 ? bundleVersion : 0,
          })}\n`,
        });
      },
    },
  ],
  define: {
    __APP_VERSION__: JSON.stringify(packageJson.version),
  },
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  server: {
    host: '127.0.0.1',
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:8787',
      },
    },
  },
});
