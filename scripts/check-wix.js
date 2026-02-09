/**
 * Script to check if WiX Toolset is installed
 * Handles both native Windows and WSL environments
 */

const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');

console.log('Checking for WiX Toolset...\n');

// Check if we're in WSL
const isWSL = process.platform === 'linux' && fs.existsSync('/proc/version') && 
  fs.readFileSync('/proc/version', 'utf8').toLowerCase().includes('microsoft');

function findWixInWindows() {
  if (!isWSL) return null;
  
  // Common WiX installation paths on Windows (newer versions first)
  const windowsPaths = [
    '/mnt/c/Program Files (x86)/WiX Toolset v3.14/bin/candle.exe',
    '/mnt/c/Program Files (x86)/WiX Toolset v3.15/bin/candle.exe',
    '/mnt/c/Program Files (x86)/WiX Toolset v3.13/bin/candle.exe',
    '/mnt/c/Program Files (x86)/WiX Toolset v3.12/bin/candle.exe',
    '/mnt/c/Program Files (x86)/WiX Toolset v3.11/bin/candle.exe',
    '/mnt/c/Program Files/WiX Toolset v3.14/bin/candle.exe',
    '/mnt/c/Program Files/WiX Toolset v3.15/bin/candle.exe',
    '/mnt/c/Program Files/WiX Toolset v3.13/bin/candle.exe',
    '/mnt/c/Program Files/WiX Toolset v3.12/bin/candle.exe',
    '/mnt/c/Program Files/WiX Toolset v3.11/bin/candle.exe',
  ];
  
  // Also check ProgramData for portable installations
  const programDataPaths = [
    '/mnt/c/ProgramData/WiX Toolset v3.14/bin/candle.exe',
    '/mnt/c/ProgramData/WiX Toolset v3.11/bin/candle.exe',
  ];
  
  const allPaths = [...windowsPaths, ...programDataPaths];
  
  for (const wixPath of allPaths) {
    if (fs.existsSync(wixPath)) {
      return wixPath;
    }
  }
  
  // Try to find any WiX installation by searching common locations
  const searchDirs = [
    '/mnt/c/Program Files (x86)',
    '/mnt/c/Program Files',
  ];
  
  for (const dir of searchDirs) {
    if (fs.existsSync(dir)) {
      try {
        const entries = fs.readdirSync(dir);
        const wixDir = entries.find(entry => 
          entry.toLowerCase().startsWith('wix toolset') && 
          fs.existsSync(path.join(dir, entry, 'bin', 'candle.exe'))
        );
        if (wixDir) {
          return path.join(dir, wixDir, 'bin', 'candle.exe');
        }
      } catch (err) {
        // Ignore errors reading directory
      }
    }
  }
  
  return null;
}

function findWixNativeWindows() {
  try {
    const result = execSync('node scripts/find-wix-path.js', {
      encoding: 'utf8',
      cwd: path.resolve(__dirname, '..'),
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    const wixPath = (result && result.trim()) || null;
    return wixPath;
  } catch {
    return null;
  }
}

function checkWix() {
  try {
    // First, try the normal PATH check
    execSync('candle.exe -?', { stdio: 'ignore' });
    console.log('✅ WiX Toolset is installed and available in PATH!');
    console.log('   You can build the MSI installer.\n');
    return true;
  } catch (error) {
    // If not in PATH, check standard install locations (e.g. Cursor terminal may not have WiX in PATH)
    const wixPath = isWSL ? findWixInWindows() : findWixNativeWindows();
    if (wixPath) {
      const dir = isWSL ? path.dirname(wixPath) : wixPath;
      console.log('✅ WiX Toolset found on disk (not in PATH for this terminal).');
      console.log(`   Location: ${dir}`);
      console.log('   The build script will add it to PATH before running.\n');
      return true;
    }
    if (isWSL) {
      // findWixInWindows already returned null
    }
    return false;
  }
}

if (checkWix()) {
  process.exit(0);
} else {
  console.log('❌ WiX Toolset is NOT installed or not accessible');
  
  if (isWSL) {
    console.log('\n⚠️  You are running in WSL.');
    console.log('   WiX Toolset is installed on Windows but not accessible from WSL.');
    console.log('\nOptions:');
    console.log('1. Run the build from Windows Command Prompt or PowerShell instead of WSL');
    console.log('2. Add WiX to WSL PATH by adding this to your ~/.bashrc or ~/.zshrc:');
    console.log('   export PATH="$PATH:/mnt/c/Program Files (x86)/WiX Toolset v3.14/bin"');
    console.log('   (Adjust the path to match your WiX installation, e.g. v3.11 or v3.14)');
    console.log('3. Use Windows cmd/PowerShell: npm run make:win');
  } else {
    console.log('\nTo install WiX Toolset:');
    console.log('1. Download from: https://wixtoolset.org/releases/');
    console.log('2. Install WiX Toolset v3.11 or later (e.g. v3.14)');
    console.log('3. Make sure "Add WiX to the system PATH" is checked during installation');
    console.log('4. Restart your terminal after installation');
    console.log('5. Verify with: candle.exe -?');
  }
  
  console.log('\nSee INSTALL_WIX.md for detailed instructions.\n');
  process.exit(1);
}
