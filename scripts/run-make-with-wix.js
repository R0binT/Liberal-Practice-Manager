/**
 * Runs electron-forge make with WiX Toolset in PATH.
 * This fixes "Could not find light.exe or candle.exe" when WiX is installed
 * but not visible in the current terminal's PATH (e.g. Cursor terminal,
 * or terminal opened before WiX was installed).
 */

const path = require('path');
const { execSync, spawnSync } = require('child_process');

const projectRoot = path.resolve(__dirname, '..');

function getWixPath() {
  try {
    const result = execSync('node scripts/find-wix-path.js', {
      encoding: 'utf8',
      cwd: projectRoot,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    const wixPath = (result && result.trim()) || null;
    return wixPath;
  } catch {
    return null;
  }
}

// Find WiX and prepend to PATH so electron-forge/maker-wix can see candle.exe and light.exe
const wixPath = getWixPath();
if (wixPath) {
  const pathSeparator = process.platform === 'win32' ? ';' : ':';
  const currentPath = process.env.PATH || '';
  if (!currentPath.includes(wixPath)) {
    process.env.PATH = `${wixPath}${pathSeparator}${currentPath}`;
    process.env.Path = process.env.PATH; // Windows uses Path as well
    console.log(`Using WiX from: ${wixPath}\n`);
  }
}

// Pass through any args (e.g. --platform=win32 --arch=x64 from make:win)
const makeArgs = process.argv.slice(2);
const args = ['electron-forge', 'make', ...makeArgs];

// Run electron-forge make with the (possibly updated) environment
const result = spawnSync('npx', args, {
  cwd: projectRoot,
  env: process.env,
  stdio: 'inherit',
  shell: true, // Required on Windows so npx is resolved
});

process.exit(result.status !== null ? result.status : 1);
