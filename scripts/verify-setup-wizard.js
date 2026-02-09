/**
 * Script to verify that the setup wizard installer was created
 */

const fs = require('fs');
const path = require('path');

const wixInstallerPath = path.join(__dirname, '..', 'out', 'make', 'wix', 'x64', 'Gestionnaire Cabinet Liberal Setup.msi');
const squirrelInstallerPath = path.join(__dirname, '..', 'out', 'make', 'squirrel.windows', 'x64', 'Gestionnaire Cabinet Liberal Setup.exe');
const zipPath = path.join(__dirname, '..', 'out', 'make', 'zip', 'win32', 'x64');

console.log('Checking for setup wizard installers...\n');

// Check for WiX MSI installer (Program Files installation)
if (fs.existsSync(wixInstallerPath)) {
  const stats = fs.statSync(wixInstallerPath);
  const sizeMB = (stats.size / (1024 * 1024)).toFixed(2);
  
  console.log('✅ WiX MSI Setup Wizard found! (Installs to Program Files)');
  console.log(`   Location: ${wixInstallerPath}`);
  console.log(`   Size: ${sizeMB} MB`);
  console.log(`   This is the installer you should distribute.\n`);
  console.log('   This installer will:');
  console.log('   - Show a setup wizard');
  console.log('   - Install to Program Files (like normal Windows software)');
  console.log('   - Create Start Menu shortcuts');
  console.log('   - Add uninstaller to Windows Settings\n');
} else {
  console.log('❌ WiX MSI installer NOT found!');
  console.log(`   Expected location: ${wixInstallerPath}\n`);
  console.log('Possible reasons:');
  console.log('1. WiX Toolset is not installed (required for MSI installer)');
  console.log('   Download from: https://wixtoolset.org/releases/');
  console.log('2. The WiX installer build failed (check build logs)');
  console.log('3. You\'re building on macOS/Linux (WiX requires Windows)\n');
}

// Check for Squirrel installer (alternative - user directory installation)
if (fs.existsSync(squirrelInstallerPath)) {
  const stats = fs.statSync(squirrelInstallerPath);
  const sizeMB = (stats.size / (1024 * 1024)).toFixed(2);
  
  console.log('✅ Squirrel Setup Wizard found! (Alternative - installs to user directory)');
  console.log(`   Location: ${squirrelInstallerPath}`);
  console.log(`   Size: ${sizeMB} MB`);
  console.log(`   Note: This installs to %LOCALAPPDATA%, not Program Files.\n`);
}

// Check for ZIP (portable version)
if (fs.existsSync(zipPath)) {
  const zipFiles = fs.readdirSync(zipPath).filter(f => f.endsWith('.zip'));
  if (zipFiles.length > 0) {
    console.log('⚠️  ZIP archive found (portable version, NOT installer):');
    console.log(`   Location: ${zipPath}`);
    console.log(`   Files: ${zipFiles.join(', ')}`);
    console.log('   Note: This is NOT a setup wizard - it\'s just the application files.\n');
  }
}

console.log('To build the setup wizard:');
console.log('  npm run make:win');
console.log('\nThe setup wizard will be created at:');
console.log('  out/make/squirrel.windows/x64/Gestionnaire Cabinet Liberal Setup.exe');
