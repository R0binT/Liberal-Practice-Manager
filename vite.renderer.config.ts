import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// https://vitejs.dev/config
export default defineConfig({
  base: './', // Use relative paths for chunks (important for Electron file:// protocol)
  plugins: [react()],
  build: {
    rollupOptions: {
      output: {
        // CRITICAL: Disable code splitting for Electron apps
        // React MUST be in the main bundle to avoid "Cannot read properties of undefined (reading 'useState')" errors
        // Electron's file:// protocol and module resolution don't work well with code splitting
        // Keeping everything in one bundle ensures React is always available
        manualChunks: () => 'main', // Force everything into a single 'main' chunk
        // Optimize chunk file names
        chunkFileNames: 'assets/[name]-[hash].js',
        entryFileNames: 'assets/[name]-[hash].js',
        assetFileNames: 'assets/[name]-[hash].[ext]',
      },
    },
    commonjsOptions: {
      include: [/node_modules/],
      transformMixedEsModules: true,
    },
    // Optimize build output
    minify: 'esbuild', // Faster than terser
    sourcemap: false, // Disable sourcemaps in production for faster builds
    // Enable CSS code splitting
    cssCodeSplit: true,
    // Optimize chunk size
    chunkSizeWarningLimit: 1000,
  },
  resolve: {
    dedupe: ['react', 'react-dom'],
    alias: {
      '@': path.resolve(__dirname, 'apps/desktop/src/renderer'),
      // Repo-root branding and static images (shared with docs/README paths).
      '@assets': path.resolve(__dirname, 'assets'),
      // Use workspace source so dev does not depend on a stale packages/shared/dist
      // after adding exports (missing exports → undefined → white screen at runtime).
      '@practice-manager/shared': path.resolve(__dirname, 'packages/shared/src/index.ts'),
    },
  },
  optimizeDeps: {
    include: ['react', 'react-dom', 'i18next', 'react-i18next', 'date-fns', 'date-fns/locale/fr'],
    // Pre-bundle dependencies for faster dev startup
    esbuildOptions: {
      target: 'es2020',
    },
  },
});
