// Script simplifié pour télécharger TinyTeX
// Note: TinyTeX est assez volumineux (~100-200 MB), donc on peut aussi
// le télécharger manuellement et le placer dans resources/tinytex/

const fs = require('fs');
const path = require('path');

const TINYTEX_DIR = path.join(__dirname, '..', 'resources', 'tinytex');

console.log('TinyTeX Setup Instructions:');
console.log('==========================\n');
console.log('Option 1: Download manually');
console.log('1. Download TinyTeX from: https://github.com/rstudio/tinytex-releases/releases');
console.log('2. Extract to:', TINYTEX_DIR);
console.log('3. Ensure pdflatex is at:', path.join(TINYTEX_DIR, 'bin', 'win32', 'pdflatex.exe'));
console.log('\nOption 2: Use R to install TinyTeX');
console.log('1. Install R: https://cran.r-project.org/');
console.log('2. Run: install.packages("tinytex")');
console.log('3. Run: tinytex::install_tinytex()');
console.log('4. Copy TinyTeX installation to:', TINYTEX_DIR);
console.log('\nOption 3: Use system LaTeX');
console.log('Install MiKTeX (Windows) or TeX Live (Linux/Mac)');
console.log('The app will automatically detect and use it.\n');

// Check if TinyTeX already exists
if (fs.existsSync(TINYTEX_DIR)) {
  console.log('✓ TinyTeX directory already exists at:', TINYTEX_DIR);
  
  // Check for pdflatex
  const platform = process.platform;
  let pdflatexPath;
  
  if (platform === 'win32') {
    pdflatexPath = path.join(TINYTEX_DIR, 'bin', 'win32', 'pdflatex.exe');
  } else if (platform === 'darwin') {
    pdflatexPath = path.join(TINYTEX_DIR, 'bin', 'universal-darwin', 'pdflatex');
  } else {
    pdflatexPath = path.join(TINYTEX_DIR, 'bin', 'x86_64-linux', 'pdflatex');
  }
  
  if (fs.existsSync(pdflatexPath)) {
    console.log('✓ pdflatex found at:', pdflatexPath);
  } else {
    console.log('⚠ pdflatex not found at expected location');
    console.log('  Expected:', pdflatexPath);
  }
} else {
  console.log('⚠ TinyTeX directory does not exist');
  console.log('  Create it at:', TINYTEX_DIR);
}

