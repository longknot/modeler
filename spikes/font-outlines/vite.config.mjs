import { defineConfig } from '../../node_modules/vite/dist/node/index.js';
export default defineConfig({
  worker: { format: 'es' },
  build: { target: 'es2022' },
  server: {
    host: '127.0.0.1',
    port: 5176,
    fs: { allow: [new URL('../../', import.meta.url).pathname] },
  },
});
