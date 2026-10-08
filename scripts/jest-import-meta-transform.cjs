'use strict';

const { createTransformer } = require('ts-jest').default;

const tsTransformer = createTransformer({
  isolatedModules: true,
  diagnostics: false,
});

/**
 * Vite's `import.meta.env` is illegal when ts-jest emits CommonJS.
 * Rewrite it to a test-controlled global before compilation.
 */
const VITE_ENV_HEADER =
  'const __viteEnv = (globalThis as unknown as { __VITE_ENV__: { DEV: boolean; VITE_LICENSE_SERVER_BASE_URL?: string; VITE_OFFLINE_DEV_LICENSE_KEY?: string | number } }).__VITE_ENV__;\n';

const rewriteImportMeta = sourceText =>
  VITE_ENV_HEADER + sourceText.replace(/import\.meta\.env/g, '__viteEnv');

module.exports = {
  process(sourceText, sourcePath, options) {
    return tsTransformer.process(rewriteImportMeta(sourceText), sourcePath, options);
  },
  getCacheKey(sourceText, sourcePath, options) {
    return tsTransformer.getCacheKey(rewriteImportMeta(sourceText), sourcePath, options);
  },
};
