/**
 * Script to set up WiX environment variables before building
 * This ensures WiX tools are accessible even if not in PATH
 */

const { execSync } = require('child_process');
const path = require('path');
const fs = require('fs');

// Import the find-wix-path script logic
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
  // Set PATH environment variable to include WiX bin directory
  const currentPath = process.env.PATH || '';
  const pathSeparator = process.platform === 'win32' ? ';' : ':';
  
  // Only add if not already in PATH
  if (!currentPath.includes(wixPath)) {
    process.env.PATH = `${wixPath}${pathSeparator}${currentPath}`;
    console.log(`✓ Added WiX to PATH: ${wixPath}`);
  } else {
    console.log(`✓ WiX already in PATH: ${wixPath}`);
  }
  
  // Also set WIX environment variable (some tools look for this)
  process.env.WIX = wixPath;
  
  // For Windows, also set Path (case-insensitive but some tools expect uppercase)
  if (process.platform === 'win32') {
    process.env.Path = process.env.PATH;
  }
  
  // Verify tools are accessible
  try {
    // Use the full path to be sure
    const candlePath = path.join(wixPath, 'candle.exe');
    const lightPath = path.join(wixPath, 'light.exe');
    
    if (!fs.existsSync(candlePath) || !fs.existsSync(lightPath)) {
      throw new Error('WiX tools not found at expected path');
    }
    
    // Try to execute (this will work if PATH is set correctly)
    execSync('candle.exe -?', { 
      stdio: 'ignore',
      env: { ...process.env, PATH: process.env.PATH }
    });
    execSync('light.exe -?', { 
      stdio: 'ignore',
      env: { ...process.env, PATH: process.env.PATH }
    });
    console.log('✓ WiX tools (candle.exe, light.exe) are accessible\n');
  } catch (error) {
    console.warn('⚠ Warning: Could not verify WiX tools are accessible');
    console.warn(`  Found at: ${wixPath}`);
    console.warn('  The build may still work if WiX is in system PATH');
    console.warn('  If build fails, try running from Windows Command Prompt or PowerShell instead of WSL\n');
  }
} else {
  console.error('❌ WiX Toolset not found');
  console.error('   Please install WiX Toolset v3.x from: https://wixtoolset.org/releases/');
  console.error('   Make sure "Add WiX to the system PATH" is checked during installation');
  console.error('   Note: If running from WSL, you may need to run the build from Windows cmd/PowerShell\n');
  process.exit(1);
}
