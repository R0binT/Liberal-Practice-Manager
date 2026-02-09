/**
 * Script to automatically increment the version number in package.json
 * Increments the patch version (1.0.0 -> 1.0.1) by default
 * Can be configured to increment minor or major version via command line args
 */

const fs = require('fs');
const path = require('path');

const packageJsonPath = path.join(__dirname, '..', 'package.json');

function incrementVersion(version, type = 'patch') {
  const parts = version.split('.').map(Number);
  
  if (parts.length !== 3) {
    throw new Error(`Invalid version format: ${version}. Expected format: x.y.z`);
  }
  
  let [major, minor, patch] = parts;
  
  switch (type) {
    case 'major':
      major++;
      minor = 0;
      patch = 0;
      break;
    case 'minor':
      minor++;
      patch = 0;
      break;
    case 'patch':
    default:
      patch++;
      break;
  }
  
  return `${major}.${minor}.${patch}`;
}

try {
  // Read package.json
  const packageJson = JSON.parse(fs.readFileSync(packageJsonPath, 'utf8'));
  const currentVersion = packageJson.version;
  
  // Get version increment type from command line (default: patch)
  const versionType = process.argv[2] || 'patch';
  
  if (!['major', 'minor', 'patch'].includes(versionType)) {
    console.error(`Invalid version type: ${versionType}. Use 'major', 'minor', or 'patch'`);
    process.exit(1);
  }
  
  // Increment version
  const newVersion = incrementVersion(currentVersion, versionType);
  
  // Update package.json
  packageJson.version = newVersion;
  fs.writeFileSync(packageJsonPath, JSON.stringify(packageJson, null, 2) + '\n', 'utf8');
  
  console.log(`Version incremented: ${currentVersion} -> ${newVersion} (${versionType})`);
  
  // Return the new version (useful for other scripts)
  process.stdout.write(newVersion);
} catch (error) {
  console.error('Error incrementing version:', error.message);
  process.exit(1);
}
