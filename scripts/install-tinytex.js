// Script pour télécharger et installer TinyTeX automatiquement
const fs = require('fs');
const path = require('path');
const https = require('https');
const http = require('http');
const { execSync } = require('child_process');
const os = require('os');
const { promisify } = require('util');

// Check if running in CI or if TINYTEX_SKIP is set
const SKIP_INSTALL = process.env.TINYTEX_SKIP === 'true' || process.env.CI === 'true';
const VERBOSE = process.env.TINYTEX_VERBOSE === 'true' || process.argv.includes('--verbose');

const PLATFORM = os.platform();
const ARCH = os.arch();

// URLs de téléchargement TinyTeX - utilise la dernière version disponible
// On va récupérer la dernière version depuis l'API GitHub
const TINYTEX_REPO = 'rstudio/tinytex-releases';
const TINYTEX_BASE_URL = 'https://github.com/rstudio/tinytex-releases/releases/latest/download';

// URLs de téléchargement TinyTeX (fallback si l'API GitHub échoue)
const TINYTEX_URLS = {
  win32: {
    x64: `${TINYTEX_BASE_URL}/tinytex-1.zip`,
    ia32: `${TINYTEX_BASE_URL}/tinytex-1.zip`,
  },
  darwin: {
    x64: `${TINYTEX_BASE_URL}/TinyTeX-1.tar.gz`,
    arm64: `${TINYTEX_BASE_URL}/TinyTeX-1.tar.gz`,
  },
  linux: {
    x64: `${TINYTEX_BASE_URL}/TinyTeX-1.tar.gz`,
    arm64: `${TINYTEX_BASE_URL}/TinyTeX-1.tar.gz`,
  },
};

// Fonction pour obtenir la dernière version depuis GitHub
async function getLatestReleaseUrl() {
  return new Promise((resolve, reject) => {
    https.get(`https://api.github.com/repos/${TINYTEX_REPO}/releases/latest`, {
      headers: { 'User-Agent': 'Node.js' }
    }, (res) => {
      let data = '';
      res.on('data', (chunk) => { data += chunk; });
      res.on('end', () => {
        try {
          const release = JSON.parse(data);
          const assets = release.assets || [];
          const tag = release.tag_name;
          
          // Trouver l'asset approprié selon la plateforme
          let assetName;
          if (PLATFORM === 'win32') {
            // Préférer TinyTeX-1-v{tag}.zip, sinon TinyTeX-v{tag}.zip
            assetName = assets.find(a => a.name === `TinyTeX-1-${tag}.zip`)?.name ||
                       assets.find(a => a.name === `TinyTeX-${tag}.zip`)?.name ||
                       assets.find(a => a.name.includes('TinyTeX') && a.name.endsWith('.zip'))?.name;
          } else {
            // Préférer TinyTeX-1-v{tag}.tar.gz, sinon TinyTeX-v{tag}.tar.gz
            assetName = assets.find(a => a.name === `TinyTeX-1-${tag}.tar.gz`)?.name ||
                       assets.find(a => a.name === `TinyTeX-${tag}.tar.gz`)?.name ||
                       assets.find(a => a.name.includes('TinyTeX') && a.name.endsWith('.tar.gz'))?.name;
          }
          
          if (assetName) {
            const url = `https://github.com/${TINYTEX_REPO}/releases/download/${tag}/${assetName}`;
            console.log(`✓ Dernière version trouvée: ${tag}`);
            console.log(`✓ Fichier: ${assetName}`);
            resolve(url);
          } else {
            console.log('⚠ Impossible de trouver l\'asset approprié, utilisation de l\'URL par défaut');
            resolve(null);
          }
        } catch (error) {
          console.log('⚠ Erreur lors de la récupération de la version, utilisation de l\'URL par défaut');
          resolve(null); // Fallback to default URLs
        }
      });
    }).on('error', () => {
      console.log('⚠ Erreur de connexion, utilisation de l\'URL par défaut');
      resolve(null); // Fallback to default URLs
    });
  });
}

const RESOURCES_DIR = path.join(__dirname, '..', 'resources');
const TINYTEX_DIR = path.join(RESOURCES_DIR, 'tinytex');
const LEGACY_TINYYTEX_DIR = path.join(RESOURCES_DIR, 'tinyytex');

function parseDownloadFileName(url) {
  try {
    const parsed = new URL(url);
    const fromDisposition = parsed.searchParams.get('response-content-disposition');
    if (fromDisposition) {
      const fileNameMatch = fromDisposition.match(/filename\*?=(?:UTF-8'')?("?)([^";]+)\1/i);
      if (fileNameMatch && fileNameMatch[2]) {
        return decodeURIComponent(fileNameMatch[2]);
      }
    }
    const pathnameName = path.basename(parsed.pathname);
    if (pathnameName) {
      return pathnameName;
    }
  } catch {
    // Fall through to plain split fallback.
  }
  return url.split('/').pop() || 'tinytex-download';
}

function validateDownloadedArchive(archivePath) {
  if (!fs.existsSync(archivePath)) {
    throw new Error(`Archive introuvable: ${archivePath}`);
  }
  const stats = fs.statSync(archivePath);
  if (stats.size < 1024) {
    throw new Error(`Archive trop petite (${stats.size} octets), téléchargement probablement invalide`);
  }
  const fd = fs.openSync(archivePath, 'r');
  try {
    const header = Buffer.alloc(8);
    fs.readSync(fd, header, 0, 8, 0);
    const isZip = header[0] === 0x50 && header[1] === 0x4b;
    const isGzip = header[0] === 0x1f && header[1] === 0x8b;
    const isHtml =
      (header[0] === 0x3c && header[1] === 0x21) || // <!DOCTYPE
      (header[0] === 0x3c && header[1] === 0x68); // <h...
    if (isHtml) {
      throw new Error('Le fichier téléchargé ressemble à une page HTML (erreur/redirect GitHub)');
    }
    if (PLATFORM === 'win32' && !isZip) {
      throw new Error('Archive invalide: un ZIP était attendu sous Windows');
    }
    if (PLATFORM !== 'win32' && !isGzip) {
      throw new Error('Archive invalide: un TAR.GZ était attendu');
    }
  } finally {
    fs.closeSync(fd);
  }
}

function downloadFile(url, dest) {
  return new Promise((resolve, reject) => {
    console.log(`Téléchargement de ${url}...`);
    const file = fs.createWriteStream(dest);
    const protocol = url.startsWith('https') ? https : http;
    
    const request = protocol.get(url, (response) => {
      // Handle redirects
      if (response.statusCode === 301 || response.statusCode === 302) {
        file.close();
        fs.unlinkSync(dest);
        return downloadFile(response.headers.location, dest).then(resolve).catch(reject);
      }
      
      if (response.statusCode !== 200) {
        file.close();
        fs.unlinkSync(dest);
        reject(new Error(`Échec du téléchargement: ${response.statusCode}`));
        return;
      }
      
      const totalSize = parseInt(response.headers['content-length'], 10);
      let downloadedSize = 0;
      
      response.on('data', (chunk) => {
        downloadedSize += chunk.length;
        if (totalSize) {
          const percent = ((downloadedSize / totalSize) * 100).toFixed(1);
          process.stdout.write(`\rProgression: ${percent}% (${(downloadedSize / 1024 / 1024).toFixed(1)} MB / ${(totalSize / 1024 / 1024).toFixed(1)} MB)`);
        }
      });
      
      response.pipe(file);
      file.on('finish', () => {
        file.close();
        if (VERBOSE) {
          console.log('\n✓ Téléchargement terminé!');
        }
        resolve();
      });
    }).on('error', (err) => {
      file.close();
      if (fs.existsSync(dest)) {
        fs.unlinkSync(dest);
      }
      reject(err);
    });
  });
}

function extractArchive(archivePath, destDir) {
  console.log('Extraction de l\'archive...');
  
  if (PLATFORM === 'win32') {
    // On Windows, try to use PowerShell's Expand-Archive or 7zip if available
    try {
      // Try PowerShell first
      execSync(`powershell -Command "Expand-Archive -Path '${archivePath}' -DestinationPath '${destDir}' -Force"`, { stdio: 'inherit' });
      console.log('✓ Extraction terminée avec PowerShell');
      return;
    } catch (error) {
      console.log('PowerShell a échoué, tentative avec 7zip...');
      try {
        // Try 7zip if available
        execSync(`7z x "${archivePath}" -o"${destDir}" -y`, { stdio: 'inherit' });
        console.log('✓ Extraction terminée avec 7zip');
        return;
      } catch (error2) {
        // Fallback: use adm-zip if installed
        try {
          const AdmZip = require('adm-zip');
          const zip = new AdmZip(archivePath);
          zip.extractAllTo(destDir, true);
          console.log('✓ Extraction terminée avec adm-zip');
          return;
        } catch (error3) {
          throw new Error('Impossible d\'extraire l\'archive. Installez 7zip ou exécutez: npm install --save-dev adm-zip');
        }
      }
    }
  } else {
    // Unix-like systems
    try {
      execSync(`tar -xzf "${archivePath}" -C "${destDir}"`, { stdio: 'inherit' });
      console.log('✓ Extraction terminée');
    } catch (error) {
      throw new Error(`Erreur lors de l'extraction: ${error.message}`);
    }
  }
}

function verifyTinyTeX() {
  console.log('Vérification de l\'installation TinyTeX...');
  
  // Check for TinyTeX subdirectory structure
  const tinytexBase = path.join(TINYTEX_DIR, 'TinyTeX');
  const basePath = fs.existsSync(tinytexBase) ? tinytexBase : TINYTEX_DIR;
  
  let pdflatexPath;
  if (PLATFORM === 'win32') {
    // Try 'windows' first (actual structure), then 'win32'
    pdflatexPath = path.join(basePath, 'bin', 'windows', 'pdflatex.exe');
    if (!fs.existsSync(pdflatexPath)) {
      pdflatexPath = path.join(basePath, 'bin', 'win32', 'pdflatex.exe');
    }
  } else if (PLATFORM === 'darwin') {
    pdflatexPath = path.join(basePath, 'bin', 'universal-darwin', 'pdflatex');
  } else {
    pdflatexPath = path.join(basePath, 'bin', 'x86_64-linux', 'pdflatex');
  }
  
  if (fs.existsSync(pdflatexPath)) {
    console.log(`✓ pdflatex trouvé à: ${pdflatexPath}`);
    
    // Try to get version
    try {
      const version = execSync(`"${pdflatexPath}" --version`, { encoding: 'utf8', timeout: 5000 });
      console.log('✓ Version:', version.split('\n')[0]);
    } catch (error) {
      console.log('⚠ Impossible d\'exécuter pdflatex (peut être normal si dépendances manquantes)');
    }
    
    return true;
  } else {
    console.log(`⚠ pdflatex non trouvé à l'emplacement attendu: ${pdflatexPath}`);
    // Try to find it elsewhere
    const possiblePaths = [
      path.join(basePath, 'bin', 'pdflatex'),
      path.join(basePath, 'pdflatex'),
      path.join(TINYTEX_DIR, 'bin', 'pdflatex'),
      path.join(TINYTEX_DIR, 'pdflatex'),
    ];
    
    for (const possiblePath of possiblePaths) {
      if (fs.existsSync(possiblePath)) {
        console.log(`✓ pdflatex trouvé à: ${possiblePath}`);
        return true;
      }
    }
    
    return false;
  }
}

async function installTinyTeX() {
  // Skip installation if requested
  if (SKIP_INSTALL) {
    if (VERBOSE) {
      console.log('⏭️  Installation de TinyTeX ignorée (TINYTEX_SKIP ou CI détecté)');
    }
    return;
  }

  if (VERBOSE) {
    console.log('=== Installation de TinyTeX ===\n');
    console.log(`Plateforme: ${PLATFORM}, Architecture: ${ARCH}\n`);
  } else {
    console.log('📦 Installation de TinyTeX...');
  }

  // Check if already installed first (quick check)
  if (fs.existsSync(TINYTEX_DIR)) {
    if (verifyTinyTeX()) {
      if (VERBOSE) {
        console.log('✓ TinyTeX est déjà installé et fonctionnel!');
      } else {
        console.log('✓ TinyTeX déjà installé');
      }
      return;
    } else {
      if (VERBOSE) {
        console.log('⚠ Installation existante semble incomplète, réinstallation...');
      }
      fs.rmSync(TINYTEX_DIR, { recursive: true, force: true });
    }
  }
  if (fs.existsSync(LEGACY_TINYYTEX_DIR) && !fs.existsSync(TINYTEX_DIR)) {
    console.warn('⚠ Ancien dossier TinyTeX détecté: tinyytex. Migration vers tinytex...');
    fs.renameSync(LEGACY_TINYYTEX_DIR, TINYTEX_DIR);
  }

  // Essayer d'obtenir la dernière version depuis GitHub
  if (VERBOSE) {
    console.log('Récupération de la dernière version de TinyTeX...');
  }
  let url = await getLatestReleaseUrl();
  
  // Fallback vers les URLs par défaut
  if (!url) {
    url = TINYTEX_URLS[PLATFORM]?.[ARCH] || TINYTEX_URLS[PLATFORM]?.x64;
  }
  
  if (!url) {
    console.warn(`⚠️  TinyTeX n'est pas disponible pour ${PLATFORM}/${ARCH}`);
    console.warn('   L\'application utilisera PDFKit comme fallback pour la génération de PDF.');
    return; // Don't fail, just warn
  }
  
  if (VERBOSE) {
    console.log(`URL de téléchargement: ${url}\n`);
  }

  // Create resources directory
  if (!fs.existsSync(RESOURCES_DIR)) {
    fs.mkdirSync(RESOURCES_DIR, { recursive: true });
    if (VERBOSE) {
      console.log(`✓ Répertoire créé: ${RESOURCES_DIR}`);
    }
  }

  const fileName = parseDownloadFileName(url);
  const downloadPath = path.join(RESOURCES_DIR, fileName);

  try {
    // Download
    await downloadFile(url, downloadPath);
    validateDownloadedArchive(downloadPath);
    console.log(`✓ Archive validée: ${downloadPath}`);
    
    // Extract
    if (!fs.existsSync(TINYTEX_DIR)) {
      fs.mkdirSync(TINYTEX_DIR, { recursive: true });
    }
    console.log(`Extraction vers: ${TINYTEX_DIR}`);
    extractArchive(downloadPath, TINYTEX_DIR);
    
    // Clean up downloaded file
    if (fs.existsSync(downloadPath)) {
      fs.unlinkSync(downloadPath);
      console.log('✓ Fichier d\'archive supprimé');
    }
    
    // Verify installation
    if (verifyTinyTeX()) {
      if (VERBOSE) {
        console.log('\n✅ TinyTeX installé avec succès!');
        console.log(`\nEmplacement: ${TINYTEX_DIR}`);
        console.log('\nProchaines étapes:');
        console.log('1. Le script va maintenant mettre à jour forge.config.ts');
        console.log('2. Vous pouvez builder l\'application avec: npm run make');
      } else {
        console.log('✅ TinyTeX installé avec succès');
      }
    } else {
      console.warn('\n⚠ Installation terminée mais pdflatex non trouvé');
      console.warn('   L\'application utilisera PDFKit comme fallback pour la génération de PDF.');
      if (VERBOSE) {
        console.warn('   Vérifiez manuellement le contenu de:', TINYTEX_DIR);
      }
    }
  } catch (error) {
    console.warn('\n⚠️  Erreur lors de l\'installation de TinyTeX:', error.message);
    console.warn('   L\'application utilisera PDFKit comme fallback pour la génération de PDF.');
    console.warn('   Vous pouvez réessayer avec: npm run install-tinytex');
    if (fs.existsSync(downloadPath)) {
      try {
        fs.unlinkSync(downloadPath);
      } catch {}
    }
    // Don't exit with error code - allow npm install to continue
    // The app will work with PDFKit fallback
  }
}

// Run installation only if this script is executed directly
if (require.main === module) {
  installTinyTeX().catch((error) => {
    console.error('Erreur fatale:', error);
    // In postinstall, don't fail the whole npm install
    if (process.env.npm_lifecycle_event === 'postinstall') {
      console.warn('⚠️  Installation de TinyTeX échouée, mais npm install continue...');
      process.exit(0);
    } else {
      process.exit(1);
    }
  });
}

module.exports = { installTinyTeX };

