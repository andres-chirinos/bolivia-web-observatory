// @ts-check
import { defineConfig } from 'astro/config';

const base = process.env.ASTRO_BASE_PATH ?? '/bolivia-web-observatory';

export default defineConfig({
  site: 'https://andres-chirinos.github.io',
  base,
  output: 'static',
});
