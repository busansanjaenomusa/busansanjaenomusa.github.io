import { defineConfig } from 'astro/config';

export default defineConfig({
  site: 'https://busansanjaenomusa.github.io',
  trailingSlash: 'ignore',
  build: { format: 'directory' },
});
