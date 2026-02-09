/**
 * Script to patch the WiX template to add UTF-8 code page support
 * This fixes the issue with special characters like "é" in "Psychologue"
 */

const fs = require('fs');
const path = require('path');

const wixTemplatePath = path.join(__dirname, '..', 'node_modules', 'electron-wix-msi', 'static', 'wix.xml');

if (!fs.existsSync(wixTemplatePath)) {
  console.error('WiX template not found at:', wixTemplatePath);
  process.exit(1);
}

let template = fs.readFileSync(wixTemplatePath, 'utf8');

// Check if Codepage is already set
if (template.includes('Codepage=')) {
  console.log('✓ WiX template already has Codepage attribute');
  process.exit(0);
}

// Add Codepage="65001" (UTF-8) to the Product element
// This allows special characters like "é" to work properly
const productRegex = /(<Product[^>]*)(>)/;
if (productRegex.test(template)) {
  template = template.replace(productRegex, (match, productTag, closingBracket) => {
    // Add Codepage if not already present
    if (!productTag.includes('Codepage=')) {
      return `${productTag} Codepage="65001"${closingBracket}`;
    }
    return match;
  });
  
  fs.writeFileSync(wixTemplatePath, template, 'utf8');
  console.log('✓ Patched WiX template to add UTF-8 code page support');
  console.log('  This fixes issues with special characters like "é" in "Psychologue"');
} else {
  console.error('Could not find Product element in WiX template');
  process.exit(1);
}
