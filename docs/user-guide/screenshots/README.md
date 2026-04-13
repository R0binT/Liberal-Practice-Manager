# User guide screenshots

PNG files here are embedded from [`../../CLIENT-USER-GUIDE.md`](../../CLIENT-USER-GUIDE.md).

## Automated capture (real app UI)

From the **repository root**:

1. `npm install`
2. One-time browser download for Playwright’s CDP client: **`npm run screenshots:install`**
3. **`npm run screenshots`**

This will:

- Temporarily run **`npm run rebuild:node-cli`** so `better-sqlite3` matches **system Node** (required by `ts-node` for `npm run seed`), then **`npm run rebuild:electron`** again at the end so your workspace is ready for **`npm start`**.
- Use an isolated app data folder under **`.cache/lpm-screenshot-session/`** (not your real practice data).
- Run **`npm run seed`** with `SCREENSHOT_FAKE_DATA=1` so lists and calendars use explicit synthetic labels (for example `Demo Patient001`) and `example.test` email addresses.
- Start **`npm run start`** with `PRACTICE_MANAGER_SCREENSHOT_MODE=1` (auto “no session password” unlock **only** for that folder) and Chrome DevTools Protocol on port **9222** (override with `SCREENSHOTS_DEBUG_PORT`).
- Drive the UI with **Playwright**, set English + a **Pro preview** in `localStorage` (development-only path), and overwrite the `ug-*.png` files in this directory.

Requirements: a **graphical desktop** (the Electron window must be able to show). Headless CI without a display is not supported unless you add a virtual framebuffer (e.g. Linux `xvfb-run`).

### Port already in use

If `9222` is taken, run:

`SCREENSHOTS_DEBUG_PORT=9223 npm run screenshots`

(PowerShell: `$env:SCREENSHOTS_DEBUG_PORT=9223; npm run screenshots`)

### Lock screen (`ug-07-unlock-screen.png`)

The automation run **does not** capture the password lock, so that file is not overwritten. Replace it manually: lock the app, then capture the window (e.g. Windows **Win+Shift+S**), and save as `ug-07-unlock-screen.png` here.

## File map (after automation)

| File | Screen |
| --- | --- |
| `ug-01-main-navigation.png` | Main window (default Patients) |
| `ug-02-patients-list.png` | Patients |
| `ug-03-appointments-calendar.png` | Appointments |
| `ug-04-billing.png` | Billing |
| `ug-05-practitioner-profile.png` | My profile |
| `ug-06-settings.png` | Settings |
| `ug-07-unlock-screen.png` | Lock / unlock (**manual**) |
| `ug-08-gdpr.png` | GDPR |
| `ug-09-quotes.png` | Quotes |
| `ug-10-monthly-revenue.png` | Monthly revenue |
| `ug-11-email-config.png` | Email & calendar sync |
| `ug-12-quotes-history.png` | Quotes history |
| `ug-13-invoice-history.png` | Invoice history |
| `ug-14-security.png` | Security |
| `ug-15-backup-restore.png` | Backup and restore |

## Replacing shots manually

Use the same filenames, or add new PNGs and update paths in `CLIENT-USER-GUIDE.md`. Do not use real patient identifiers in images you send to clients; the seed data is fictional but still treat exports as sensitive.
