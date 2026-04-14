import type { Theme } from '@mui/material/styles';
import type { SystemStyleObject } from '@mui/system';

import { LIGHT_INPUT_SURFACE } from '@/theme/mui-theme';

const sidebarWidth = 'var(--sidebar-width)';

/** Centralized MUI `sx` props mirroring legacy Tailwind layout tokens (CSS variables preserved). */
export const layoutSx: Record<string, SystemStyleObject<Theme>> = {
  viewShell: {
    display: 'flex',
    flex: 1,
    minHeight: 0,
    width: '100%',
    minWidth: 0,
    flexDirection: 'column',
    overflowX: 'hidden',
    overflowY: 'hidden',
  },
  viewHeader: {
    mb: 3,
    display: 'flex',
    flexShrink: 0,
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 2,
    '@media (max-width: 768px)': {
      flexDirection: 'column',
      alignItems: 'stretch',
    },
  },
  viewHeaderTitle: {
    fontSize: 'var(--font-size-3xl)',
    fontWeight: 600,
    color: 'text.primary',
    '@media (max-width: 768px)': { fontSize: 'var(--font-size-2xl)' },
  },
  /** Top row under AppBar: optional intro (left) + actions (right). Used by `FeaturePageLayout`. */
  featurePageHeader: {
    display: 'flex',
    flexShrink: 0,
    flexWrap: 'wrap',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 2,
    mb: 3,
    minWidth: 0,
    width: '100%',
    '@media (max-width: 768px)': {
      flexDirection: 'column',
      alignItems: 'stretch',
    },
  },
  featurePageHeaderIntro: {
    flex: 1,
    minWidth: 0,
    maxWidth: { md: 'min(100%, 42rem)' },
  },
  featurePageHeaderActions: {
    display: 'flex',
    flexWrap: 'wrap',
    gap: 1,
    alignItems: 'center',
    justifyContent: 'flex-end',
    flexShrink: 0,
    minWidth: 0,
    maxWidth: '100%',
  },
  /** Main column below the feature header (flex child, full width). */
  featurePageBody: {
    flex: 1,
    minHeight: 0,
    width: '100%',
    minWidth: 0,
    display: 'flex',
    flexDirection: 'column',
    overflowX: 'hidden',
    overflowY: 'auto',
    scrollBehavior: 'smooth',
  },
  /** Default typography for `FeaturePageLayout` intro slot. */
  featurePageIntroText: {
    m: 0,
    color: 'text.secondary',
    fontSize: '0.95rem',
    lineHeight: 1.5,
  },
  /** Scrollable column for list rows; pair with `pageLayoutSx.contentSurface` for chrome. */
  listContainer: {
    display: 'flex',
    minHeight: 0,
    minWidth: 0,
    flex: 1,
    flexDirection: 'column',
    overflow: 'hidden',
    overflowY: 'auto',
  },
  patientItem: {
    display: 'flex',
    width: '100%',
    flexShrink: 0,
    cursor: 'pointer',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 2,
    borderBottom: '1px solid',
    borderColor: 'divider',
    p: 2,
    transition: 'background-color 0.2s',
    '&:hover': { bgcolor: 'var(--color-gray-50)' },
    '&:last-child': { borderBottom: 'none' },
    '@media (max-width: 768px)': { flexDirection: 'column', alignItems: 'flex-start' },
  },
  patientInfoH3: {
    mb: 1,
    fontSize: 'var(--font-size-xl)',
    fontWeight: 600,
    color: 'text.primary',
  },
  patientInfoP: {
    fontSize: 'var(--font-size-base)',
    lineHeight: 'var(--line-height-normal)',
    color: 'text.secondary',
  },
  patientActions: {
    display: 'flex',
    gap: 1,
    '@media (max-width: 768px)': { width: '100%', justifyContent: 'flex-start' },
  },
  /** Page form padding only; outer chrome comes from `pageLayoutSx.contentSurface`. */
  formCard: {
    width: '100%',
    maxWidth: '100%',
    p: 'var(--card-padding)',
  },
  formRow: {
    display: 'grid',
    gridTemplateColumns: { xs: '1fr', md: 'repeat(2, 1fr)' },
    gap: 2,
  },
  formSection: {
    mb: 3,
    '&:last-of-type': { mb: 0 },
  },
  formSectionTitle: {
    m: 0,
    mb: 2,
    fontSize: '1.1rem',
    fontWeight: 600,
    color: 'text.primary',
  },
  authShell: {
    display: 'flex',
    minHeight: '100dvh',
    width: '100%',
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    p: 3,
    background:
      'radial-gradient(ellipse 70% 40% at 50% 0%, rgba(52,152,219,0.1), transparent), var(--color-bg-secondary)',
    '.dark-mode &': {
      background:
        'radial-gradient(ellipse 70% 40% at 50% 0%, rgba(0,163,196,0.16), transparent), var(--color-bg-secondary)',
    },
  },
  authMain: {
    display: 'flex',
    minHeight: 0,
    flex: 1,
    flexDirection: 'column',
    alignItems: 'stretch',
    justifyContent: 'stretch',
    p: 0,
  },
  authCard: {
    width: '100%',
    maxWidth: 'min(32rem, 100%)',
    borderRadius: 'var(--radius-2xl)',
    border: '1px solid',
    borderColor: 'divider',
    bgcolor: 'background.paper',
    p: 'var(--spacing-2xl)',
    boxShadow: 'var(--shadow-xl)',
  },
  authCardBrand: {
    mb: 2,
    display: 'flex',
    alignItems: 'center',
    gap: 2,
  },
  authCardMark: {
    height: 44,
    width: 44,
    flexShrink: 0,
    borderRadius: 'var(--radius-lg)',
    background:
      'linear-gradient(to bottom right, var(--color-primary-light), var(--color-primary))',
    boxShadow: 'var(--shadow-md)',
  },
  authCardProductName: {
    m: 0,
    fontSize: 'var(--font-size-md)',
    fontWeight: 600,
    lineHeight: 'var(--line-height-tight)',
    color: 'text.primary',
  },
  authCardProductTagline: {
    m: 0,
    mt: 0.5,
    fontSize: 'var(--font-size-xs)',
    lineHeight: 'var(--line-height-normal)',
    color: 'text.secondary',
  },
  authCardTitle: {
    mb: 1,
    fontSize: 'var(--font-size-2xl)',
    fontWeight: 600,
    lineHeight: 'var(--line-height-tight)',
    color: 'text.primary',
  },
  authCardDescription: {
    mb: 3,
    fontSize: 'var(--font-size-sm)',
    lineHeight: 'var(--line-height-relaxed)',
    color: 'text.secondary',
  },
  authCardActions: {
    display: 'flex',
    flexDirection: 'column',
    gap: 2,
    '& button': { width: '100%' },
  },
  authLoadingRow: {
    display: 'flex',
    alignItems: 'center',
    gap: 2,
    fontSize: 'var(--font-size-md)',
    color: 'text.secondary',
  },
  viewLoadingSpinner: {
    height: 40,
    width: 40,
    flexShrink: 0,
    borderRadius: '50%',
    border: '3px solid',
    borderColor: 'divider',
    borderTopColor: 'primary.main',
    animation: 'spin 0.8s linear infinite',
    '@keyframes spin': {
      to: { transform: 'rotate(360deg)' },
    },
    '@media (prefers-reduced-motion: reduce)': {
      animation: 'none',
      borderColor: 'primary.main',
      opacity: 0.85,
    },
  },
  formErrorText: {
    mt: 1,
    display: 'block',
    fontSize: '0.875rem',
    color: 'error.main',
  },
  settingsContainer: {
    maxWidth: '100%',
    mx: 0,
    width: '100%',
    display: 'grid',
    gap: 2,
  },
  settingsSection: {
    p: 'var(--card-padding, 1.5rem)',
    display: 'flex',
    flexDirection: 'column',
    gap: 2,
  },
  settingsSectionTitle: {
    m: 0,
    fontSize: '1.1rem',
    fontWeight: 600,
    color: 'text.primary',
  },
  settingsItem: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 1.5,
    border: '1px solid',
    borderColor: 'divider',
    borderRadius: 'var(--radius-md)',
    px: 2,
    py: 1.5,
    bgcolor: 'transparent',
    flexWrap: 'wrap',
  },
  settingsItemContent: { minWidth: 0, flex: 1 },
  settingsLabel: { mb: 0.5, display: 'block', fontWeight: 500, color: 'text.primary' },
  settingsDescription: {
    m: 0,
    fontSize: '0.9rem',
    lineHeight: 1.5,
    color: 'text.secondary',
  },
  settingsItemControl: {
    minWidth: { xs: '100%', sm: 220 },
    maxWidth: '100%',
    flexShrink: 0,
  },
  modalInlineForm: {
    display: 'flex',
    width: '100%',
    minWidth: 0,
    flexDirection: 'column',
    gap: 2,
  },
  /** Replaces legacy FORM_GROUP (label spacing for raw inputs / TextField wrappers). */
  formGroup: {
    mb: 2,
    '& > label': {
      mb: 1,
      display: 'block',
      fontWeight: 500,
      fontSize: 'var(--font-size-base)',
      color: 'text.primary',
    },
  },
  /** Native `<input>` / `<select>` styling (replaces FORM_CONTROL class). */
  formControl: {
    width: '100%',
    minHeight: 40,
    boxSizing: 'border-box',
    borderRadius: 'var(--input-border-radius)',
    borderWidth: 'var(--input-border-width)',
    borderStyle: 'solid',
    borderColor: (theme: Theme) =>
      theme.palette.mode === 'light' ? 'rgba(38, 44, 55, 0.26)' : theme.palette.divider,
    bgcolor: (theme: Theme) =>
      theme.palette.mode === 'light' ? LIGHT_INPUT_SURFACE : theme.palette.background.paper,
    px: 'var(--input-padding-x)',
    py: 1,
    fontFamily: 'inherit',
    fontSize: 'var(--input-font-size)',
    color: 'text.primary',
    transition: 'border-color 0.2s, box-shadow 0.2s, background-color 0.2s',
    '&:hover': {
      borderColor: (theme: Theme) =>
        theme.palette.mode === 'light' ? 'rgba(38, 44, 55, 0.38)' : undefined,
    },
    '&:focus': {
      borderColor: 'primary.main',
      boxShadow: 'var(--input-focus-ring)',
      outline: 'none',
    },
    '@media (max-width: 900px)': {
      minHeight: 32,
      py: 0.5,
      fontSize: '0.8125rem',
    },
  },
  /** Native `<textarea>` — same field chrome as `formControl` with vertical resize. */
  formControlMultiline: {
    width: '100%',
    boxSizing: 'border-box',
    borderRadius: 'var(--input-border-radius)',
    borderWidth: 'var(--input-border-width)',
    borderStyle: 'solid',
    borderColor: (theme: Theme) =>
      theme.palette.mode === 'light' ? 'rgba(38, 44, 55, 0.26)' : theme.palette.divider,
    bgcolor: (theme: Theme) =>
      theme.palette.mode === 'light' ? LIGHT_INPUT_SURFACE : theme.palette.background.paper,
    px: 'var(--input-padding-x)',
    py: 'var(--input-padding-y)',
    fontFamily: 'inherit',
    fontSize: 'var(--input-font-size)',
    color: 'text.primary',
    minHeight: '5.25rem',
    resize: 'vertical' as const,
    transition: 'border-color 0.2s, box-shadow 0.2s, background-color 0.2s',
    '&:hover': {
      borderColor: (theme: Theme) =>
        theme.palette.mode === 'light' ? 'rgba(38, 44, 55, 0.38)' : undefined,
    },
    '&:focus': {
      borderColor: 'primary.main',
      boxShadow: 'var(--input-focus-ring)',
      outline: 'none',
    },
  },
  /** Read-only / disabled numeric display (totals). */
  formControlDisabled: {
    width: '100%',
    minHeight: 40,
    boxSizing: 'border-box',
    borderRadius: 'var(--input-border-radius)',
    borderWidth: 'var(--input-border-width)',
    borderStyle: 'solid',
    borderColor: (theme: Theme) =>
      theme.palette.mode === 'light' ? 'rgba(38, 44, 55, 0.2)' : theme.palette.divider,
    bgcolor: (theme: Theme) =>
      theme.palette.mode === 'light'
        ? 'rgba(220, 224, 233, 0.55)'
        : theme.palette.action.disabledBackground,
    px: 'var(--input-padding-x)',
    py: 1,
    fontFamily: 'inherit',
    fontSize: 'var(--input-font-size)',
    color: 'text.secondary',
    cursor: 'not-allowed',
    opacity: 0.95,
    '@media (max-width: 900px)': {
      minHeight: 32,
      py: 0.5,
      fontSize: '0.8125rem',
    },
  },
  formActions: {
    mt: 3,
    display: 'flex',
    gap: 2,
  },
  filtersFormActions: {
    mt: 1,
    display: 'flex',
    gap: 2,
    borderTop: '1px solid',
    borderColor: 'divider',
    pt: 2,
  },
  formInModal: {
    display: 'flex',
    flex: 1,
    flexDirection: 'column',
    overflowY: 'auto',
    bgcolor: 'transparent',
    p: 3,
    boxShadow: 'none',
  },
  modalHeader: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 2,
    borderBottom: '2px solid',
    borderColor: 'divider',
    bgcolor: 'background.paper',
    px: 3,
    py: 2,
    '& h2': {
      m: 0,
      fontSize: 'var(--font-size-2xl)',
      fontWeight: 600,
      color: 'text.primary',
    },
  },
  modalBody: {
    flex: '1 1 auto',
    overflowY: 'auto',
    p: 'var(--modal-padding)',
  },
  modalFooter: {
    display: 'flex',
    justifyContent: 'flex-end',
    gap: 1,
    borderTop: '2px solid',
    borderColor: 'divider',
    bgcolor: 'var(--color-bg-tertiary)',
    px: 3,
    py: 2,
    '& button': { minWidth: 120 },
  },
  modalBackdrop: {
    position: 'fixed',
    inset: 0,
    zIndex: 'var(--z-modal-backdrop)',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    bgcolor: 'var(--modal-backdrop-bg)',
    p: 3,
    backdropFilter: 'blur(var(--modal-backdrop-blur))',
  },
  modalCloseButton: {
    height: 36,
    width: 36,
    flexShrink: 0,
    borderRadius: 1,
    border: 0,
    bgcolor: 'transparent',
    p: 0,
    fontSize: '1.75rem',
    fontWeight: 300,
    lineHeight: 1,
    color: 'text.secondary',
    transition: 'color 0.2s, background-color 0.2s',
    '&:hover': {
      bgcolor: 'var(--color-gray-200)',
      color: 'text.primary',
    },
  },
  /** Dark sidebar footer — lock app (replaces native `sidebarLock` button styles). */
  sidebarLockButton: {
    width: '100%',
    cursor: 'pointer',
    borderRadius: 1,
    border: '1px solid rgba(255,255,255,0.22)',
    bgcolor: 'rgba(255,255,255,0.08)',
    px: 'var(--spacing-md)',
    py: 'var(--spacing-sm)',
    fontSize: 'var(--font-size-base)',
    fontWeight: 500,
    color: 'rgba(255,255,255,0.95)',
    textTransform: 'none',
    transition: 'border-color 0.2s, background-color 0.2s',
    '@media (prefers-reduced-motion: reduce)': {
      transition: 'none',
    },
    '&:hover': {
      borderColor: 'rgba(255,255,255,0.35)',
      bgcolor: 'rgba(255,255,255,0.14)',
    },
    '&:focus-visible': {
      outline: 'var(--focus-ring-width) solid rgba(255,255,255,0.65)',
      outlineOffset: 'var(--focus-ring-offset)',
    },
  },
  /** Dialog paper base (replaces MODAL_CONTENT + animate). */
  modalContentPaper: {
    display: 'flex',
    maxHeight: '95vh',
    width: '100%',
    maxWidth: 'var(--modal-max-width)',
    flexDirection: 'column',
    overflow: 'hidden',
    borderRadius: 'var(--modal-border-radius)',
    bgcolor: 'background.paper',
    boxShadow: 'var(--modal-shadow)',
  },
  /** Horizontal cluster (badges, meta). */
  uiCluster: {
    display: 'flex',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 1,
  },
  uiClusterMd: {
    display: 'flex',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 2,
  },
  /** Checkbox / small control groups (e.g. PDF display fields). */
  uiFormChoiceWrap: {
    display: 'flex',
    flexWrap: 'wrap',
    alignItems: 'center',
    columnGap: 1.5,
    rowGap: 0.75,
    mt: 0.5,
  },
  /** Separator block under main content (e.g. actions footer). */
  uiSectionDividerTop: {
    mt: 3,
    pt: 3,
    borderTop: '1px solid',
    borderColor: 'divider',
  },
  /** Small section title (secondary emphasis). */
  uiMutedHeading: {
    m: 0,
    mb: 1.5,
    fontSize: '0.95rem',
    fontWeight: 600,
    color: 'text.secondary',
  },
  /** Radio / binary choice row under a field label. */
  uiFormChoiceRow: {
    display: 'flex',
    flexWrap: 'wrap',
    alignItems: 'center',
    columnGap: 2,
    rowGap: 1,
    mt: 1,
  },
  /** Checkbox groups (e.g. display field toggles). */
  uiCheckboxGrid: {
    display: 'flex',
    flexWrap: 'wrap',
    gap: '0.75rem 1.5rem',
    mt: 0.5,
  },
  uiChoiceLabel: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: 1,
    cursor: 'pointer',
  },
  uiChoiceLabelDense: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: 0.5,
    cursor: 'pointer',
  },
  appRoot: {
    display: 'flex',
    height: '100vh',
    width: '100%',
    minHeight: 0,
    flexDirection: 'row',
    overflow: 'hidden',
  },
  mainContent: {
    display: 'flex',
    minHeight: 0,
    minWidth: 0,
    width: '100%',
    flex: 1,
    overflowX: 'hidden',
    overflowY: 'auto',
    px: { xs: 2, md: 3 },
    pt: { xs: 7, md: 3 },
    pb: { xs: 2, md: 3 },
    scrollBehavior: 'smooth',
    background:
      'radial-gradient(ellipse 85% 45% at 50% -15%, rgba(52,152,219,0.07), transparent), var(--color-bg-secondary)',
    '.dark-mode &': {
      background:
        'radial-gradient(ellipse 85% 45% at 50% -15%, rgba(0,163,196,0.14), transparent), var(--color-bg-secondary)',
    },
    '&:focus': { outline: 'none' },
    '&:focus-visible': {
      outlineWidth: 'var(--focus-ring-width)',
      outlineStyle: 'solid',
      outlineColor: 'var(--focus-ring-color)',
      outlineOffset: 4,
    },
  },
  drawerScrim: {
    position: 'fixed',
    inset: 0,
    zIndex: 1099,
    m: 0,
    cursor: 'pointer',
    border: 0,
    p: 0,
    bgcolor: 'var(--color-bg-overlay)',
    transition: 'opacity 0.2s',
    '@media (prefers-reduced-motion: reduce)': { transition: 'none' },
  },
};

export const getSidebarSx = (
  isViewportNarrow: boolean,
  isDrawerOpen: boolean
): SystemStyleObject<Theme> => ({
  display: 'flex',
  minHeight: 0,
  flexDirection: 'column',
  overflow: 'hidden',
  bgcolor: 'var(--color-bg-header)',
  color: 'var(--color-text-inverse)',
  width: sidebarWidth,
  minWidth: sidebarWidth,
  boxShadow: '2px 0 12px rgba(0,0,0,0.12)',
  ...(isViewportNarrow
    ? {
        position: 'fixed',
        left: 0,
        top: 0,
        zIndex: 1200,
        height: '100dvh',
        maxHeight: '100vh',
        width: `min(${sidebarWidth}, 88vw)`,
        minWidth: 0,
        maxWidth: '20rem',
        transition: 'transform 0.2s ease-out, visibility 0.2s, box-shadow 0.2s',
        '@media (prefers-reduced-motion: reduce)': { transition: 'none' },
        transform: isDrawerOpen ? 'translateX(0)' : 'translateX(-100%)',
        visibility: isDrawerOpen ? 'visible' : 'hidden',
        pointerEvents: isDrawerOpen ? 'auto' : 'none',
        boxShadow: isDrawerOpen ? '0 8px 24px rgba(0,0,0,0.2)' : 'none',
      }
    : {}),
});

export { pageLayoutSx } from './page-layout-sx';

export const getDrawerScrimSx = (isDrawerOpen: boolean): SystemStyleObject<Theme> => ({
  ...layoutSx.drawerScrim,
  opacity: isDrawerOpen ? 1 : 0,
  pointerEvents: isDrawerOpen ? 'auto' : 'none',
});

export const getMainContentSx = (
  narrow: boolean,
  drawerOpen: boolean
): SystemStyleObject<Theme> => ({
  ...layoutSx.mainContent,
  ...(narrow && drawerOpen ? { touchAction: 'none', overflow: 'hidden' } : {}),
});
