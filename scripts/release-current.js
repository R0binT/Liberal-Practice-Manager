/**
 * Release the current version (no bump): tag v{version} and push to trigger GitHub Actions.
 * Use this to release the exact version in package.json (e.g. 1.0.0).
 *
 * Usage: npm run release:current
 */

const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');
const { ensureGhCli } = require('./utils/ensure-gh');

const projectRoot = path.resolve(__dirname, '..');
const packageJsonPath = path.join(projectRoot, 'package.json');

function run(cmd, options = {}) {
  return execSync(cmd, {
    cwd: projectRoot,
    encoding: 'utf8',
    stdio: options.silent ? 'pipe' : 'inherit',
    ...options,
  });
}

function getVersion() {
  const pkg = JSON.parse(fs.readFileSync(packageJsonPath, 'utf8'));
  return pkg.version;
}

async function main() {
  try {
    await ensureGhCli();

    const version = getVersion();
    const tag = `v${version}`;

    console.log(`Releasing current version ${tag} (no bump)...\n`);

    // Check if tag already exists (local or remote)
    let tagExists = false;
    try {
      const existing = run(`git tag -l "${tag}"`, { silent: true }).trim();
      if (existing) {
        tagExists = true;
      }
    } catch (_) {}
    if (!tagExists) {
      try {
        const remoteRef = run(`git ls-remote origin refs/tags/${tag}`, { silent: true }).trim();
        if (remoteRef) {
          tagExists = true;
        }
      } catch (_) {}
    }

    if (tagExists) {
      console.log(`Tag ${tag} already exists, skipping tag creation.`);
    } else {
      run(`git tag -a ${tag} -m "Release ${tag}"`);
      console.log(`\nPushing tag ${tag}...`);
      run(`git push origin ${tag}`);
    }

    // Trigger the GitHub Actions workflow
    console.log(`\nTriggering GitHub Actions workflow...`);
    run(`gh workflow run build-windows.yml`);

    console.log(`\nDone. GitHub Actions workflow has been triggered for ${tag}.`);
  } catch (error) {
    if (error.stdout) process.stdout.write(error.stdout);
    if (error.stderr) process.stderr.write(error.stderr);
    console.error('\nRelease failed:', error.message);
    process.exit(1);
  }
}

main();
