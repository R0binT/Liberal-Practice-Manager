import { defineConfig } from 'vite';

// https://vitejs.dev/config
export default defineConfig({
  build: {
    // Optimize preload script build
    minify: 'esbuild', // Faster than terser
    sourcemap: false, // Disable sourcemaps in production for faster builds
  },
});
