import { defineConfig } from 'vite';
import { resolve } from 'node:path';

export default defineConfig({
  build: {
    rollupOptions: {
      input: {
        main: resolve('index.html'),
        peta: resolve('peta.html'),
        analisis: resolve('analisis.html'),
        login: resolve('login.html'),
        admin: resolve('admin.html')
      }
    }
  }
});