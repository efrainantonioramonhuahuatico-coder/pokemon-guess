import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwind from '@tailwindcss/vite';

export default defineConfig({
  // Relative paths work on GitHub Pages project URLs and root-domain hosting.
  base: './',
  plugins: [react(), tailwind()],
});
