/**
 * Checks if the GitHub CLI (gh) is installed and available in PATH.
 * If not in PATH, tries to find it in common install locations.
 * If not installed at all, prompts the user to install it.
 */

const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const readline = require('readline');

const WINDOWS_GH_PATHS = [
  path.join(process.env.LOCALAPPDATA || '', 'Programs', 'GitHub CLI'),
  path.join(process.env.PROGRAMFILES || '', 'GitHub CLI'),
  path.join(process.env['PROGRAMFILES(X86)'] || '', 'GitHub CLI'),
];

function isGhAvailable() {
  try {
    execSync('gh --version', { stdio: 'pipe' });
    return true;
  } catch {
    return false;
  }
}

/**
 * On Windows, gh may be installed but not in PATH for this session.
 * Try to find it and add its directory to PATH for the current process.
 */
function tryAddGhToPath() {
  if (process.platform !== 'win32') return false;

  for (const dir of WINDOWS_GH_PATHS) {
    const ghExe = path.join(dir, 'gh.exe');
    if (fs.existsSync(ghExe)) {
      process.env.PATH = `${dir};${process.env.PATH}`;
      return isGhAvailable();
    }
  }
  return false;
}

function isWSL() {
  try {
    const release = fs.readFileSync('/proc/version', 'utf8');
    return /microsoft|wsl/i.test(release);
  } catch {
    return false;
  }
}

function ask(question) {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  return new Promise((resolve) => {
    rl.question(question, (answer) => {
      rl.close();
      resolve(answer.trim().toLowerCase());
    });
  });
}

function getInstallInfo() {
  if (process.platform === 'win32') {
    return {
      name: 'winget',
      command: 'winget install --id GitHub.cli --accept-source-agreements --accept-package-agreements',
      manual: '  winget install GitHub.cli\n  or download from https://cli.github.com',
    };
  }

  if (process.platform === 'linux' || isWSL()) {
    return {
      name: 'apt',
      command: [
        'sudo mkdir -p -m 755 /etc/apt/keyrings',
        'wget -qO- https://cli.github.com/packages/githubcli-archive-keyring.gpg | sudo tee /etc/apt/keyrings/githubcli-archive-keyring.gpg > /dev/null',
        'sudo chmod go+r /etc/apt/keyrings/githubcli-archive-keyring.gpg',
        'echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/githubcli-archive-keyring.gpg] https://cli.github.com/packages stable main" | sudo tee /etc/apt/sources.list.d/github-cli.list > /dev/null',
        'sudo apt update',
        'sudo apt install gh -y',
      ].join(' && '),
      manual: '  See https://github.com/cli/cli/blob/trunk/docs/install_linux.md',
    };
  }

  if (process.platform === 'darwin') {
    return {
      name: 'brew',
      command: 'brew install gh',
      manual: '  brew install gh\n  or download from https://cli.github.com',
    };
  }

  return {
    name: 'manual',
    command: null,
    manual: '  Download from https://cli.github.com',
  };
}

function isGhAuthenticated() {
  try {
    execSync('gh auth status', { stdio: 'pipe' });
    return true;
  } catch {
    return false;
  }
}

async function ensureGhCli() {
  // Already in PATH
  let found = isGhAvailable();

  // Installed but not in PATH (common on Windows after fresh install)
  if (!found && tryAddGhToPath()) {
    console.log('Found GitHub CLI, added to PATH for this session.\n');
    found = true;
  }

  if (!found) {
    // Not installed at all — prompt to install
    const info = getInstallInfo();

    console.log('GitHub CLI (gh) is not installed.');

    if (!info.command) {
      console.error(`Please install it manually:\n${info.manual}`);
      process.exit(1);
    }

    const answer = await ask(`Would you like to install it now via ${info.name}? (y/n): `);

    if (answer !== 'y' && answer !== 'yes') {
      console.error('GitHub CLI is required to trigger workflows. Aborting.');
      process.exit(1);
    }

    console.log(`\nInstalling GitHub CLI via ${info.name}...\n`);
    try {
      execSync(info.command, { stdio: 'inherit' });
    } catch {
      // winget exits non-zero when package is already installed — that's fine
    }

    // Check again: maybe it's now available or we can find it
    if (isGhAvailable() || tryAddGhToPath()) {
      found = true;
    }

    if (!found) {
      console.error('\ngh is still not available in PATH.');
      console.error('Please close and reopen your terminal, then run the command again.');
      process.exit(1);
    }
  }

  // gh is available — check authentication
  if (!isGhAuthenticated()) {
    console.log('GitHub CLI is not authenticated. Running "gh auth login"...\n');
    try {
      execSync('gh auth login', { stdio: 'inherit' });
    } catch {
      console.error('\nAuthentication failed. Please run "gh auth login" manually.');
      process.exit(1);
    }
  }
}

module.exports = { ensureGhCli };
