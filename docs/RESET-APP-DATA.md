# Reset app data (factory reset)

Use this when local state is inconsistent (e.g. after changing how the app stores config or OS unlock) and you want a **clean slate**.

## Before you start

1. **Quit the desktop app completely** (all windows closed).
2. **Back up** anything you need: export JSON from Settings if you want to keep patients/invoices.

## Full reset (recommended)

Removes **entire** user data folders the app may have used (canonical + legacy Electron names):

```bash
npm run reset-app-data -- --yes
```

The `--yes` flag is required to avoid accidental deletion.

Folders are under the usual OS app-data location, e.g. on Windows:

`%APPDATA%\Gestionnaire Cabinet Liberal`  
and legacy names such as `practice-manager`, `Liberal Practice Manager`, `liberal-practice-manager`.

## Database-only wipe

Deletes only `facturation.db` (and `-wal` / `-shm`) in **every** known folder above—leaves other files (if any) in those directories:

```bash
npm run wipe
```

## OS unlock (keytar)

Neither script removes the **keytar** entry used for “unlock with OS”. If you want that cleared too:

- **Service:** `com.liberalpracticemanager.desktop`
- **Account:** `os-unlock-dek-v1`

On **Windows**, use **Credential Manager** → **Windows Credentials**.  
On **macOS**, use **Keychain Access** and search for the service name.

After a full reset, re-open the app; it will recreate data under the canonical folder (`Gestionnaire Cabinet Liberal`) because `main` sets `app.setPath('userData', …)` to that path.
