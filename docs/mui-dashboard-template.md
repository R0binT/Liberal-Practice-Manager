# MUI dashboard template reference

The desktop renderer shell follows the **Material UI dashboard layout** pattern documented on [MUI Templates](https://mui.com/store/) (dashboard / admin-style apps: fixed **AppBar**, primary **Drawer** navigation, **main** content region with toolbar offset).

**Pinned reference:** MUI Toolpad / Store **Dashboard** layout conventions (React + MUI, not Next.js-specific), adapted for this **Electron + Vite** app:

- `HashRouter` via `createHashRouter` so routing works with **`base: './'`** and the **`file://`** protocol in packaged builds.
- **Permanent** drawer on `md+`, **temporary** drawer on narrow viewports (matches responsive dashboard templates).
- Theme tokens extended in `apps/desktop/src/renderer/theme/mui-theme.ts` for AppBar/Drawer/toolbar alignment with MUI dashboard styling.
- Route composition centralized in `apps/desktop/src/renderer/routes/` (`app-router`, `feature-routes`, title/path helpers).
- Shared shell/layout handled by `apps/desktop/src/renderer/layout/authenticated-layout.tsx` and `apps/desktop/src/renderer/layout/dashboard-shell.tsx`.
- Feature pages use shared layout primitives (`FeaturePageLayout`, `FeatureListPageCard`) to keep toolbar/actions/sections consistent.
- Mobile behavior uses compact controls and responsive spacing directly from the global MUI theme and layout `sx` tokens.
