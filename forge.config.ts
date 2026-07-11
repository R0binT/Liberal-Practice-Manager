import { execSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import type { ForgeConfig } from '@electron-forge/shared-types';
import { MakerSquirrel } from '@electron-forge/maker-squirrel';
import { MakerWix } from '@electron-forge/maker-wix';
import { MakerZIP } from '@electron-forge/maker-zip';
import { MakerDMG } from '@electron-forge/maker-dmg';
import { MakerDeb } from '@electron-forge/maker-deb';
import { MakerRpm } from '@electron-forge/maker-rpm';
import { AutoUnpackNativesPlugin } from '@electron-forge/plugin-auto-unpack-natives';
import { VitePlugin } from '@electron-forge/plugin-vite';
import { FusesPlugin } from '@electron-forge/plugin-fuses';
import { FuseV1Options, FuseVersion } from '@electron/fuses';

const WINDOWS_ICON_PATH = 'assets/icons/icon.ico';
const MAC_ICON_PATH = 'assets/icons/icon.icns';
const LINUX_ICON_PATH = existsSync('assets/icons/icon.png') ? 'assets/icons/icon.png' : 'assets/logo.png';
const PACKAGER_ICON_BASE = existsSync(WINDOWS_ICON_PATH) || existsSync(MAC_ICON_PATH)
  ? 'assets/icons/icon'
  : undefined;
const WIX_ICON_PATH = existsSync(WINDOWS_ICON_PATH) ? WINDOWS_ICON_PATH : undefined;
const DMG_ICON_PATH = existsSync(MAC_ICON_PATH) ? MAC_ICON_PATH : undefined;

const requireCjs = createRequire(import.meta.url);
const { assertNotWslForElectronDev } = requireCjs('./scripts/assert-not-wsl-electron.cjs');

const config: ForgeConfig = {
  hooks: {
    preStart: async () => {
      assertNotWslForElectronDev();
      // Forge's "Preparing native dependencies" can rebuild for system Node; re-align to Electron ABI.
      execSync('npm run rebuild:electron', { stdio: 'inherit' });
    },
  },
  packagerConfig: {
    asar: {
      // Native modules are copied under ".vite/build/node_modules" by vite.main.config.ts.
      // Explicitly unpack that tree so ".node" binaries can be loaded at runtime.
      unpackDir: '.vite/build/node_modules',
    },
    // arch will be specified via command line for Windows builds
    ...(PACKAGER_ICON_BASE ? { icon: PACKAGER_ICON_BASE } : {}),
    extraResource: [
      'apps/desktop/src/main/fonts/calibri.ttf',
      'apps/desktop/src/main/fonts/calibrib.ttf',
      'scripts/windows-user-consent.ps1',
      'resources/tinytex',
    ],
    // Do not set packagerConfig.ignore here: @electron-forge/plugin-vite injects a function
    // that only ships the Vite output under `.vite/`. A custom ignore array replaces that and
    // bloats the packaged app (Forge prints a warning when ignore is a non-function).
  },
  makers: [
    {
      name: '@electron-forge/maker-wix',
      config: {
        language: 1033,
        manufacturer: 'Robin THIRY',
        ...(WIX_ICON_PATH ? { icon: WIX_ICON_PATH } : {}),
        // Use shortName without special characters to avoid code page 1252 issues
        shortName: 'Liberal Practice Manager',
        // CRITICAL: Fixed upgrade code - DO NOT CHANGE THIS
        // This UUID identifies all versions as the same product, enabling automatic updates
        // If you change this, Windows will treat new installers as a different product
        upgradeCode: 'A1B2C3D4-E5F6-4789-A012-B345C678D901',
        // Add UI options to allow directory selection
        ui: {
          chooseDirectory: true,
        },
      },
    },
    // Windows: WiX installer (creates MSI setup wizard that installs to Program Files)
    // This creates a proper Windows installer with setup wizard
    // Installs to: C:\Program Files\Liberal Practice Manager\ (or Program Files (x86))
    // Creates Start Menu shortcuts and uninstaller
    // REQUIRES: WiX Toolset must be installed (download from https://wixtoolset.org/releases/)
    // Output: out/make/wix/x64/Liberal Practice Manager Setup.msi
    // NOTE: If WiX is not installed, this maker will fail. Install WiX Toolset or use Squirrel maker instead.
    // new MakerWix({
    //   name: 'Liberal Practice Manager',
    //   description: 'Desktop billing app for psychologists: patients, appointments, invoices and quotes with PDF generation',
    //   manufacturer: 'Robin Thiry',
    //   // Install to Program Files (default behavior)
    //   // Users can choose installation directory during setup
    //   // Creates proper Windows installer with wizard
    //   exe: 'Liberal Practice Manager',
    //   icon: 'assets/icons/icon.ico', // Application icon
    //   // UI options for the installer
    //   ui: {
    //     chooseDirectory: true, // Allow users to choose installation directory
    //   },
    // }),
    // // Windows: Squirrel installer (alternative - installs to %LOCALAPPDATA%)
    // // Kept as backup option - installs to user directory instead of Program Files
    // // Note: May fail on macOS/Linux due to Wine/Mono limitations with .nupkg creation
    // new MakerSquirrel({
    //   name: 'liberal-practice-manager',
    //   setupExe: 'Liberal Practice Manager Setup.exe',
    //   setupIcon: 'assets/icons/icon.ico',
    //   authors: 'Robin Thiry',
    //   description: 'Desktop billing app for psychologists: patients, appointments, invoices and quotes with PDF generation',
    //   noDelta: true,
    // }),
    // Windows: ZIP with executable (portable version) - Always works!
    new MakerZIP({}, ['win32']),
    // macOS: DMG
    new MakerDMG({
      background: undefined,
      format: 'UDZO',
      ...(DMG_ICON_PATH ? { icon: DMG_ICON_PATH } : {}),
    }),
    // macOS: ZIP
    new MakerZIP({}, ['darwin']),
    // Linux: RPM and DEB
    new MakerRpm({
      options: {
        icon: LINUX_ICON_PATH,
      },
    }),
    new MakerDeb({
      options: {
        icon: LINUX_ICON_PATH,
      },
    }),
  ],
  plugins: [
    // Unpack .node native addons (e.g. better-sqlite3-multiple-ciphers, keytar) from asar when packaging
    new AutoUnpackNativesPlugin({}),
    new VitePlugin({
      // `build` can specify multiple entry builds, which can be Main process, Preload scripts, Worker process, etc.
      // If you are familiar with Vite configuration, it will look really familiar.
      build: [
        {
          // `entry` is just an alias for `build.lib.entry` in the corresponding file of `config`.
          entry: 'apps/desktop/src/main/framework/main.ts',
          config: 'vite.main.config.ts',
          target: 'main',
        },
        {
          entry: 'apps/desktop/src/preload/preload.ts',
          config: 'vite.preload.config.ts',
          target: 'preload',
        },
      ],
      renderer: [
        {
          name: 'main_window',
          config: 'vite.renderer.config.ts',
        },
      ],
    }),
    // Fuses are used to enable/disable various Electron functionality
    // at package time, before code signing the application
    new FusesPlugin({
      version: FuseVersion.V1,
      [FuseV1Options.RunAsNode]: false,
      [FuseV1Options.EnableCookieEncryption]: true,
      [FuseV1Options.EnableNodeOptionsEnvironmentVariable]: false,
      [FuseV1Options.EnableNodeCliInspectArguments]: false,
      [FuseV1Options.EnableEmbeddedAsarIntegrityValidation]: true,
      // Native addons like better-sqlite3-multiple-ciphers/keytar load from app.asar.unpacked.
      // Keeping this fuse true can block module resolution in packaged builds.
      [FuseV1Options.OnlyLoadAppFromAsar]: false,
    }),
  ],
};

export default config;
