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

function runSafe(cmd) {
  try {
    return run(cmd, { silent: true }).trim();
  } catch (_) {
    return '';
  }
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

    // Check local and remote tag state separately for clearer output.
    const localTag = runSafe(`git tag -l "${tag}"`);
    const hasLocalTag = Boolean(localTag);

    // Prefer GitHub API for remote checks. This avoids SSH key issues from git ls-remote.
    const remoteTagViaGh = runSafe(`gh api repos/{owner}/{repo}/git/ref/tags/${tag} --jq .ref`);
    const hasRemoteTagViaGh = remoteTagViaGh.endsWith(`/tags/${tag}`);

    // Fallback for environments without gh auth.
    const remoteTagViaGit = hasRemoteTagViaGh
      ? ''
      : runSafe(`git ls-remote origin refs/tags/${tag}`);
    const hasRemoteTagViaGit = Boolean(remoteTagViaGit);

    const hasRemoteTag = hasRemoteTagViaGh || hasRemoteTagViaGit;

    if (hasLocalTag || hasRemoteTag) {
      console.log(`Tag state for ${tag}: local=${hasLocalTag} remote=${hasRemoteTag}`);
      console.log(`Tag ${tag} already exists, skipping tag creation.`);
      if (hasLocalTag && !hasRemoteTag) {
        console.log(`\nNote: ${tag} exists only locally. Push it with: git push origin ${tag}`);
      }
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
