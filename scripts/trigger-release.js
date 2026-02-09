/**
 * Triggers a release build on GitHub by:
 * 1. Bumping the version in package.json (patch by default)
 * 2. Committing package.json
 * 3. Creating a git tag v{version}
 * 4. Pushing the current branch and the tag
 * 5. Triggering the GitHub Actions workflow
 *
 * Usage:
 *   npm run release           # bump patch, tag, push
 *   npm run release:patch     # same
 *   npm run release:minor     # bump minor, tag, push
 *   npm run release:major    # bump major, tag, push
 */

const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');
const { ensureGhCli } = require('./utils/ensure-gh');

const projectRoot = path.resolve(__dirname, '..');
const packageJsonPath = path.join(projectRoot, 'package.json');

const bumpType = process.argv[2] || 'patch';
if (!['major', 'minor', 'patch'].includes(bumpType)) {
  console.error('Usage: node trigger-release.js [major|minor|patch]');
  process.exit(1);
}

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

    console.log('Triggering release build on GitHub...\n');

    // 1. Bump version in package.json
    run(`node scripts/increment-version.js ${bumpType}`, { stdio: 'inherit' });
    const version = getVersion();
    const tag = `v${version}`;

    // 2. Check if tag already exists (local or remote)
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

    // 3. Commit package.json
    run('git add package.json');
    try {
      run(`git commit -m "Release ${tag}"`);
    } catch (e) {
      const out = (e.stdout || '') + (e.stderr || '');
      if (e.status === 1 && /nothing to commit|no changes/.test(out)) {
        console.log('package.json unchanged, continuing...');
      } else {
        throw e;
      }
    }

    // 4. Create tag if it doesn't exist
    if (tagExists) {
      console.log(`Tag ${tag} already exists, skipping tag creation.`);
    } else {
      run(`git tag ${tag}`);
    }

    // 5. Push current branch and tag (if new)
    const branch = run('git rev-parse --abbrev-ref HEAD', { silent: true }).trim();
    console.log(`\nPushing branch "${branch}"...`);
    run(`git push origin ${branch}`);
    if (!tagExists) {
      console.log(`Pushing tag ${tag}...`);
      run(`git push origin ${tag}`);
    }

    // 6. Trigger the GitHub Actions workflow
    console.log(`\nTriggering GitHub Actions workflow...`);
    run(`gh workflow run build-windows.yml`);

    console.log(`\nDone. Release ${tag} has been pushed. GitHub Actions workflow has been triggered.`);
  } catch (error) {
    if (error.stdout) process.stdout.write(error.stdout);
    if (error.stderr) process.stderr.write(error.stderr);
    console.error('\nRelease trigger failed:', error.message);
    process.exit(1);
  }
}

main();
