// @ts-check
import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';
import tailwindcss from '@tailwindcss/vite';

// https://astro.build/config
export default defineConfig({
  site: 'https://edj-photo.com',
  output: 'static',
  integrations: [sitemap({ filter: (page) => !/\/prints\/(thanks|error)\/$/.test(page) })],
  vite: {
    plugins: [tailwindcss()],
  },
});
