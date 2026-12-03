import { defineConfig } from 'vite';
import vituum from 'vituum';
import nunjucks from '@vituum/vite-plugin-nunjucks';
import { siteIndexPlugin } from './scripts/site-index.mjs';

export default defineConfig({
  plugins: [
    siteIndexPlugin(),
    vituum(),
    nunjucks({
      root: './src',
    }),
  ],

  server: {
    open: false,
  },

  preview: {
    open: false,
  },

  build: {
    emptyOutDir: true,
  },
});
