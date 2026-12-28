// @ts-check
import { defineConfig } from 'astro/config';

import react from '@astrojs/react';

import tailwindcss from '@tailwindcss/vite';

// https://astro.build/config
export default defineConfig({
  // En el servidor se publica en una subcarpeta (ej. BASE_PATH=/Afiliaciones);
  // en local queda en la raíz
  base: process.env.BASE_PATH || '/',

  integrations: [react()],

  vite: {
    plugins: [tailwindcss()]
  }
});