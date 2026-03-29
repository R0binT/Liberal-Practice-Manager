# App password (master key wrapping)

## Model

- **Master key** (32 bytes): encrypts patient-related fields at rest in SQLite.
- **OS layer**: Electron `safeStorage` encrypts an **inner payload** stored in DB meta (`security:masterKey`).
- **Legacy inner payload**: base64-encoded raw master key (32 bytes after decode).
- **Password inner payload** (`PMW2` magic): `magic | salt(16) | iv(12) | ciphertext | gcmTag(16)` where ciphertext is the master key, using **AES-256-GCM** with a key derived via **scrypt** (`N=32768`, `r=8`, `p=1`) from the user’s app password.

Unlock therefore requires:

1. Successful OS decryption (`safeStorage`), and  
2. If the payload is password-wrapped, the correct **app password**.

## Minimum password length

`MIN_APP_PASSWORD_LENGTH` (currently `10`) is defined in `@practice-manager/shared` and enforced in main (`validateAppPasswordOrThrow`) and in the renderer for UX hints.

## IPC

| Channel | Purpose |
|--------|---------|
| `auth:setup` | `(appPassword: string)` — first-time setup; always stores password-wrapped key. |
| `auth:unlock` | `(appPassword?: string)` — required when storage is password-wrapped. |
| `auth:getUnlockKeyFormat` | `'none' \| 'legacy' \| 'password'` — drives lock-screen UI. |
| `auth:migrateAppPassword` | `(appPassword)` — legacy → password while **unlocked**. |
| `auth:changeAppPassword` | `(newPassword)` — re-wrap while **unlocked**. |
| `auth:getOsUnlockState` | `{ supported, enabled }` — platform + whether OS unlock is configured. |
| `auth:enableOsUnlock` | While **unlocked**; stores sealed master key + DEK in **keytar**. |
| `auth:disableOsUnlock` | While **unlocked**; removes meta + keytar entry. |
| `auth:unlockWithOs` | `(reason: string)` — system user verification then load master key from OS unlock path. |
| `auth:statusChanged` | **Main → renderer** — payload is current `AuthStatus` after unlock / lock / setup. |

## Optional: unlock with the system (Touch ID / Windows Hello / PIN)

- **Not a replacement for the app password** by default: users still set/use the app password; OS unlock is an **optional** convenience after enabling it in **Settings → Unlock with the system**.
- **Mechanism**: While unlocked, the app generates a random 32-byte DEK, **AES-256-GCM**-seals the current master key, stores the ciphertext in SQLite meta (`security:osUnlockBlob`), and stores the DEK in **keytar** (macOS Keychain / Windows Credential Manager).
- **Unlock**: **macOS** — `systemPreferences.promptTouchID(reason)` then read DEK from keytar and decrypt. **Windows** — `UserConsentVerifier` via bundled `scripts/windows-user-consent.ps1` (Hello / PIN / password prompt), then keytar + decrypt. **Linux** — not supported in the desktop build (`supported: false`).
- **WSL / `\\wsl$\` paths**: Starting the **Windows** app from WSL leaves sources on `\\wsl$\...` or `\\wsl.localhost\...`. PowerShell `-File` on those paths often **never shows Hello**. The main process **copies** the script to `%TEMP%` on a normal drive letter and passes the prompt in **`LPM_USER_CONSENT_MESSAGE`** (no fragile argv quoting). If problems remain, run `npm start` from **Windows** (cmd/PowerShell) with the repo on **`C:\...`**. A **Linux** Electron binary under WSL cannot use Windows Hello — install/run the Windows build.
- **Recovery**: If keytar data is missing (new machine, cleared vault), use the **app password** (or legacy flow), then disable/re-enable OS unlock in Settings.

## UX

- **New installs**: setup collects password + confirmation.
- **Legacy DB**: lock screen stays one-click until user enables an app password under **Settings → App password**.
- **Forgotten password**: recovery is not implemented; data cannot be decrypted without the password (by design).

## Code map

- `src/main/services/security/key-wrap.ts` — wrap / unwrap / magic detection  
- `src/main/services/security/auth.ts` — persistence, migration, `getUnlockKeyFormat`  
- `src/main/ipc/handlers/auth.ts` — IPC wiring  
- `src/renderer/components/AuthView.tsx` — setup + unlock forms  
- `src/renderer/components/SettingsView.tsx` — migrate + change password + OS unlock toggle  
- `src/main/services/security/os-unlock.ts` — keytar + platform prompts + enable/disable  
- `src/main/services/security/os-unlock-crypto.ts` — AES-GCM seal/open for OS unlock blob  
- `scripts/windows-user-consent.ps1` — Windows `UserConsentVerifier` (poll `GetResults()` + WinForms `DoEvents` message pump; avoids STA deadlock from `Task.GetResult()`). The helper is spawned with a **visible** PowerShell console (`windowsHide: false`); a hidden console often prevents Hello from appearing. Stderr is drained to avoid pipe deadlocks. Main calls **`focusMainWindowAfterSystemCredential()`** after OS unlock to restore focus.  

## Tests

- `src/main/services/security/__tests__/key-wrap.test.ts` — round-trip, wrong password, distinct wraps.

## Setup failure rollback

If `migrateSensitiveDataToEncrypted` fails after the wrapped key was written, `setupSecurity` clears the in-memory master key, removes `security:masterKey` from meta, and resets `security:encrypted` so the user can retry first-time setup (DB may still need restore if migration partially wrote—document backups).

## Session lock (idle + OS)

- **Manual lock**: sidebar control; clears the in-memory master key (`lockSecurity`).
- **Idle auto-lock**: renderer schedules a timer from **Settings → Session lock** (localStorage `session-idle-lock-minutes`). Activity (`pointerdown`, `keydown`, `wheel`, `touchstart`, throttled) resets the timer. This is a **policy hint** (not a hard guarantee if the renderer is stuck); OS sleep/screen lock and manual lock remain the authoritative clears in main.
- **OS-triggered lock**: main listens to `powerMonitor` **`suspend`** and **`lock-screen`**; if the app was unlocked, it calls `lockSecurity()` and sends **`auth:sessionLocked`** so the UI refreshes to the lock screen.
- **Grace after user unlock**: for ~12s after a successful **password / OS / setup** unlock, **spurious** `suspend` / `lock-screen` events are ignored (Windows Hello and similar can emit them and would otherwise clear the key immediately).
- **Push auth status**: main sends **`auth:statusChanged`** with `'unlocked' \| 'locked' \| 'uninitialized'` after unlock, lock, and setup so the renderer stays in sync even if `invoke` timing is odd.

## Review notes (internal)

- **Change password while unlocked** is intentional (session already open); tighten with re-prompt if needed.
- **scrypt** runs on the main thread; consider worker/offload for very slow devices.
- **Rate limiting** unlock attempts not implemented yet.
