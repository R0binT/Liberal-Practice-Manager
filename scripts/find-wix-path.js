/**
 * Script to find WiX Toolset installation path on Windows
 * Returns the bin directory path if found
 */

const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

function findWixPath() {
  // Common WiX installation paths (newer versions first)
  const possiblePaths = [
    'C:\\Program Files (x86)\\WiX Toolset v3.14\\bin',
    'C:\\Program Files (x86)\\WiX Toolset v3.15\\bin',
    'C:\\Program Files (x86)\\WiX Toolset v3.13\\bin',
    'C:\\Program Files (x86)\\WiX Toolset v3.12\\bin',
    'C:\\Program Files (x86)\\WiX Toolset v3.11\\bin',
    'C:\\Program Files\\WiX Toolset v3.14\\bin',
    'C:\\Program Files\\WiX Toolset v3.15\\bin',
    'C:\\Program Files\\WiX Toolset v3.13\\bin',
    'C:\\Program Files\\WiX Toolset v3.12\\bin',
    'C:\\Program Files\\WiX Toolset v3.11\\bin',
  ];

  // First, try to find via PATH
  try {
    const result = execSync('where.exe candle.exe', { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
    if (result && result.trim()) {
      const candlePath = result.trim().split('\n')[0];
      const binDir = path.dirname(candlePath);
      if (fs.existsSync(path.join(binDir, 'candle.exe')) && fs.existsSync(path.join(binDir, 'light.exe'))) {
        return binDir;
      }
    }
  } catch (error) {
    // where.exe not found or candle.exe not in PATH
  }

  // Try common installation paths
  for (const wixPath of possiblePaths) {
    if (fs.existsSync(wixPath) && 
        fs.existsSync(path.join(wixPath, 'candle.exe')) && 
        fs.existsSync(path.join(wixPath, 'light.exe'))) {
      return wixPath;
    }
  }

  // Try to find any WiX installation by searching Program Files
  const programFilesPaths = [
    'C:\\Program Files (x86)',
    'C:\\Program Files',
  ];

  // Search Program Files for any WiX Toolset v3.x folder (finds 3.11, 3.14, 3.15, etc.)
  for (const basePath of programFilesPaths) {
    if (fs.existsSync(basePath)) {
      try {
        const entries = fs.readdirSync(basePath);
        const wixDirs = entries.filter(
          (entry) =>
            entry.toLowerCase().startsWith('wix toolset') &&
            fs.existsSync(path.join(basePath, entry, 'bin', 'candle.exe')) &&
            fs.existsSync(path.join(basePath, entry, 'bin', 'light.exe'))
        );
        // Prefer newest version (e.g. v3.14 over v3.11)
        if (wixDirs.length > 0) {
          wixDirs.sort((a, b) => b.localeCompare(a, undefined, { numeric: true }));
          return path.join(basePath, wixDirs[0], 'bin');
        }
      } catch (err) {
        // Ignore errors reading directory
      }
    }
  }

  return null;
}

const wixPath = findWixPath();
if (wixPath) {
  console.log(wixPath);
  process.exit(0);
} else {
  console.error('WiX Toolset not found');
  process.exit(1);
}
