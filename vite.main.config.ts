import { defineConfig, loadEnv } from 'vite';
import { copyFileSync, cpSync, mkdirSync, existsSync, writeFileSync, rmSync } from 'fs';
import { join, dirname } from 'path';

// https://vitejs.dev/config
export default defineConfig(({ mode }) => {
  // Load .env file so we can inject Google OAuth2 credentials at build time
  const env = loadEnv(mode || 'production', process.cwd(), '');

  return {
  define: {
    'process.env.GOOGLE_CLIENT_ID': JSON.stringify(env.GOOGLE_CLIENT_ID || ''),
    'process.env.GOOGLE_CLIENT_SECRET': JSON.stringify(env.GOOGLE_CLIENT_SECRET || ''),
    'process.env.MICROSOFT_CLIENT_ID': JSON.stringify(env.MICROSOFT_CLIENT_ID || ''),
    'process.env.MICROSOFT_CLIENT_SECRET': JSON.stringify(env.MICROSOFT_CLIENT_SECRET || ''),
  },
  build: {
    // Optimize main process build
    minify: 'esbuild', // Faster than terser
    sourcemap: false, // Disable sourcemaps in production for faster builds
    rollupOptions: {
      // Native modules must be required at runtime, not bundled
      external: ['better-sqlite3-multiple-ciphers', 'keytar'],
      output: {
        // Ensure fonts directory is copied
        assetFileNames: assetInfo => {
          if (assetInfo.name && assetInfo.name.endsWith('.ttf')) {
            return 'fonts/[name][extname]';
          }
          return '[name][extname]';
        },
      },
    },
  },
  plugins: [
    {
      name: 'copy-fonts',
      closeBundle() {
        // Copy fonts to build directory after build
        const srcFontsDir = join(__dirname, 'apps', 'desktop', 'src', 'main', 'fonts');
        const buildFontsDir = join(__dirname, '.vite', 'build', 'fonts');
        const buildDataDir = join(__dirname, '.vite', 'build', 'data');

        // Create fonts directory
        if (existsSync(srcFontsDir)) {
          if (!existsSync(buildFontsDir)) {
            mkdirSync(buildFontsDir, { recursive: true });
          }

          const fontFiles = ['calibri.ttf', 'calibrib.ttf'];
          fontFiles.forEach(file => {
            const srcFile = join(srcFontsDir, file);
            const destFile = join(buildFontsDir, file);
            if (existsSync(srcFile)) {
              copyFileSync(srcFile, destFile);
              console.log(`Copied ${file} to build directory`);
            }
          });
        }

        // Create data directory and copy PDFKit's AFM files to prevent errors
        // PDFKit looks for standard fonts in a 'data' directory
        if (!existsSync(buildDataDir)) {
          mkdirSync(buildDataDir, { recursive: true });
        }

        // Try to copy AFM files from PDFKit's node_modules
        try {
          const pdfkitPath = require.resolve('pdfkit/package.json');
          const pdfkitDir = dirname(pdfkitPath);
          const pdfkitDataDir = join(pdfkitDir, 'js', 'data');

          if (existsSync(pdfkitDataDir)) {
            const afmFiles = ['Helvetica.afm', 'Helvetica-Bold.afm'];
            afmFiles.forEach(file => {
              const srcFile = join(pdfkitDataDir, file);
              const destFile = join(buildDataDir, file);
              if (existsSync(srcFile)) {
                copyFileSync(srcFile, destFile);
                console.log(`Copied ${file} to data directory`);
              }
            });
          }
        } catch (error) {
          // If we can't find PDFKit's AFM files, create a minimal dummy file
          // This prevents the ENOENT error even though PDFKit won't use it
          const dummyAfmPath = join(buildDataDir, 'Helvetica.afm');
          if (!existsSync(dummyAfmPath)) {
            // Minimal AFM file content (just enough to prevent file read errors)
            const minimalAfm = `StartFontMetrics 4.1
Comment Generated
FontName Helvetica
FullName Helvetica
FamilyName Helvetica
Weight Medium
ItalicAngle 0
IsFixedPitch false
CharacterSet StandardEncoding
FontBBox -166 -225 1000 931
CapHeight 718
XHeight 523
Descender -207
Ascender 718
StdHW 100
StdVW 100
StartCharMetrics 1
C 32 ; WX 278 ; N space ; B 0 0 0 0 ;
EndCharMetrics
EndFontMetrics
`;
            writeFileSync(dummyAfmPath, minimalAfm);
            console.log('Created minimal Helvetica.afm to prevent PDFKit errors');
          }
        }

        // plugin-vite packages only ".vite/*" files into app.asar.
        // Copy native runtime modules into ".vite/build/node_modules" so
        // require("better-sqlite3-multiple-ciphers") / require("keytar") resolve in production.
        const runtimeModules = ['better-sqlite3-multiple-ciphers', 'keytar', 'bindings', 'file-uri-to-path'];
        const buildNodeModulesDir = join(__dirname, '.vite', 'build', 'node_modules');
        if (!existsSync(buildNodeModulesDir)) {
          mkdirSync(buildNodeModulesDir, { recursive: true });
        }
        runtimeModules.forEach(moduleName => {
          const srcModuleDir = join(__dirname, 'node_modules', moduleName);
          const destModuleDir = join(buildNodeModulesDir, moduleName);
          if (existsSync(srcModuleDir)) {
            if (existsSync(destModuleDir)) {
              rmSync(destModuleDir, { recursive: true, force: true });
            }
            cpSync(srcModuleDir, destModuleDir, { recursive: true });
            console.log(`Copied runtime module ${moduleName} to build directory`);
          }
        });
      },
    },
  ],
  };
});
