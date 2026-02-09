// Script pour mettre à jour forge.config.ts avec TinyTeX
const fs = require('fs');
const path = require('path');

const FORGE_CONFIG_PATH = path.join(__dirname, '..', 'forge.config.ts');
const TINYTEX_DIR = path.join(__dirname, '..', 'resources', 'tinytex');

function updateForgeConfig() {
  console.log('Mise à jour de forge.config.ts...');
  
  if (!fs.existsSync(FORGE_CONFIG_PATH)) {
    console.error('❌ forge.config.ts non trouvé');
    process.exit(1);
  }
  
  let configContent = fs.readFileSync(FORGE_CONFIG_PATH, 'utf8');
  const hasTinytexInConfig = configContent.includes("'resources/tinytex'");
  const tinytexDirExists = fs.existsSync(TINYTEX_DIR);
  
  // If TinyTeX directory does NOT exist (e.g. on CI), remove from config to avoid ENOENT during packaging
  if (!tinytexDirExists) {
    if (hasTinytexInConfig) {
      console.log('⚠️  TinyTeX n\'est pas installé, suppression de resources/tinytex de forge.config.ts');
      configContent = configContent.replace(/,\s*'resources\/tinytex'/g, '');
      configContent = configContent.replace(/'resources\/tinytex',\s*/g, '');
      fs.writeFileSync(FORGE_CONFIG_PATH, configContent, 'utf8');
      console.log('✓ forge.config.ts mis à jour (resources/tinytex retiré)');
    }
    return;
  }
  
  // TinyTeX is installed: ensure it's in extraResource
  if (hasTinytexInConfig) {
    if (process.env.TINYTEX_VERBOSE === 'true') {
      console.log('✓ TinyTeX est déjà dans forge.config.ts');
    }
    return;
  }
  
  // Find extraResource array and add TinyTeX
  const extraResourcePattern = /extraResource:\s*\[([^\]]*)\]/s;
  const match = configContent.match(extraResourcePattern);
  
  if (match) {
    const currentResources = match[1];
    // Check if it's already there
    if (currentResources.includes('tinytex')) {
      console.log('✓ TinyTeX est déjà configuré');
      return;
    }
    
    // Add TinyTeX to the list
    const newResources = currentResources.trim();
    const lines = newResources.split('\n').filter(line => line.trim());
    const lastLine = lines[lines.length - 1];
    const indent = lastLine.match(/^\s*/)[0];
    
    // Remove trailing comma from last item if present
    const cleanedLastLine = lastLine.replace(/,$/, '');
    lines[lines.length - 1] = cleanedLastLine;
    
    // Add TinyTeX
    lines.push(`${indent}'resources/tinytex',`);
    
    const newExtraResource = lines.join('\n');
    configContent = configContent.replace(
      extraResourcePattern,
      `extraResource: [\n${newExtraResource}\n    ],`
    );
    
    fs.writeFileSync(FORGE_CONFIG_PATH, configContent, 'utf8');
    if (process.env.TINYTEX_VERBOSE === 'true' || process.argv.includes('--verbose')) {
      console.log('✓ forge.config.ts mis à jour avec TinyTeX');
    }
  } else {
    console.error('❌ Impossible de trouver extraResource dans forge.config.ts');
    process.exit(1);
  }
}

updateForgeConfig();

