# MUI dashboard template reference

The desktop renderer shell follows the **Material UI dashboard layout** pattern documented on [MUI Templates](https://mui.com/store/) (dashboard / admin-style apps: fixed **AppBar**, primary **Drawer** navigation, **main** content region with toolbar offset).

**Pinned reference:** MUI Toolpad / Store **Dashboard** layout conventions (React + MUI, not Next.js-specific), adapted for this **Electron + Vite** app:

- `HashRouter` via `createHashRouter` so routing works with **`base: './'`** and the **`file://`** protocol in packaged builds.
- **Permanent** drawer on `md+`, **temporary** drawer on narrow viewports (matches responsive dashboard templates).
- Theme tokens extended in `apps/desktop/src/renderer/theme/mui-theme.ts` for AppBar/Drawer/toolbar alignment with MUI dashboard styling.
