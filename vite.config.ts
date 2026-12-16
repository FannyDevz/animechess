import fs from 'node:fs';
import { defineConfig } from 'vite';

const https = fs.existsSync('.cert/key.pem') && fs.existsSync('.cert/cert.pem')
  ? { key: fs.readFileSync('.cert/key.pem'), cert: fs.readFileSync('.cert/cert.pem') }
  : undefined;

export default defineConfig({
  server: { https },
  preview: { https },
  build: { rollupOptions: { input: { menu: 'index.html', normal: 'normal.html', custom: 'custom.html', katalog: 'katalog.html' } } },
});
