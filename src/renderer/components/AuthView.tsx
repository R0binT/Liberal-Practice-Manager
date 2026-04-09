import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Paper from '@mui/material/Paper';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

import appLogo from '../../../assets/logo.png';
import { layoutSx } from '@/lib/layout-sx';

import { MIN_APP_PASSWORD_LENGTH } from '../../shared/types';

type AuthStatus = Awaited<ReturnType<Window['electronAPI']['auth']['getStatus']>>;
type UnlockKeyFormat = Awaited<ReturnType<Window['electronAPI']['auth']['getUnlockKeyFormat']>>;

interface AuthViewProps {
  authStatus: AuthStatus | null;
  onAuthStatusChange: () => Promise<void>;
}

const mapAuthErrorMessage = (
  error: unknown,
  t: (key: string, opts?: Record<string, unknown>) => string
): string => {
  const message = error instanceof Error ? error.message : String(error);
  if (message.includes('APP_PASSWORD_INVALID')) {
    return t('auth.passwordInvalid');
  }
  if (message.includes('APP_PASSWORD_TOO_SHORT')) {
    return t('auth.passwordTooShort', { min: MIN_APP_PASSWORD_LENGTH });
  }
  if (message.includes('APP_PASSWORD_REQUIRED')) {
    return t('auth.passwordRequired');
  }
  if (message.includes('OS secure storage is not available')) {
    return t('auth.setupWithoutSessionLockError');
  }
  return t('auth.genericError');
};

/** After Windows Hello / system prompts, Electron may not return focus to the webview. */
const scheduleRefocusMainWindow = (): void => {
  requestAnimationFrame(() => {
    void window.electronAPI.shell.focusMainWindow();
  });
};

const mapOsUnlockErrorMessage = (
  error: unknown,
  t: (key: string, opts?: Record<string, unknown>) => string
): string => {
  const message = error instanceof Error ? error.message : String(error);
  if (message.includes('OS_UNLOCK_NOT_ENABLED')) {
    return t('auth.osUnlockNotEnabled');
  }
  if (message.includes('OS_UNLOCK_NOT_AVAILABLE')) {
    return t('auth.osUnlockNotAvailable');
  }
  if (message.includes('OS_UNLOCK_KEY_MISSING')) {
    return t('auth.osUnlockKeyMissing');
  }
  if (
    message.includes('User canceled') ||
    message.includes('UserCanceled') ||
    message.includes('UserConsentVerificationResult: UserCanceled') ||
    message.includes('async status: Canceled')
  ) {
    return t('auth.osUnlockCancelled');
  }
  if (
    message.includes('DeviceNotPresent') ||
    message.includes('NotConfiguredForUser') ||
    message.includes('NotAvailable') ||
    message.includes('CredentialPromptCanceled')
  ) {
    return t('auth.osUnlockNotAvailable');
  }
  return t('auth.osUnlockFailed');
};

const AuthView = ({ authStatus, onAuthStatusChange }: AuthViewProps): React.JSX.Element | null => {
  const { t } = useTranslation();
  const [isActionPending, setIsActionPending] = useState<boolean>(false);
  const [isOsUnlockPending, setIsOsUnlockPending] = useState<boolean>(false);
  const [isOsSetupPending, setIsOsSetupPending] = useState<boolean>(false);
  const [isOptionalSetupPending, setIsOptionalSetupPending] = useState<boolean>(false);
  const [unlockKeyFormat, setUnlockKeyFormat] = useState<UnlockKeyFormat | null>(null);
  const [unlockFormatLoadFailed, setUnlockFormatLoadFailed] = useState<boolean>(false);
  const [setupPassword, setSetupPassword] = useState<string>('');
  const [setupPasswordConfirm, setSetupPasswordConfirm] = useState<string>('');
  const [unlockPassword, setUnlockPassword] = useState<string>('');
  const [formError, setFormError] = useState<string>('');
  const [osUnlock, setOsUnlock] = useState<{ supported: boolean; enabled: boolean } | null>(null);

  const setupLabel = t('auth.setup');
  const unlockLabel = t('auth.unlock');

  useEffect(() => {
    if (authStatus !== 'locked' && authStatus !== 'uninitialized') {
      setUnlockKeyFormat(null);
      setUnlockFormatLoadFailed(false);
      setOsUnlock(null);
      return;
    }
    let cancelled = false;
    const loadState = async (): Promise<void> => {
      setUnlockFormatLoadFailed(false);
      setOsUnlock(null);
      try {
        if (authStatus === 'locked') {
          const [format, osState] = await Promise.all([
            window.electronAPI.auth.getUnlockKeyFormat(),
            window.electronAPI.auth.getOsUnlockState(),
          ]);
          if (!cancelled) {
            setUnlockKeyFormat(format);
            setUnlockFormatLoadFailed(false);
            setOsUnlock(osState);
          }
          return;
        }
        const osState = await window.electronAPI.auth.getOsUnlockState();
        if (!cancelled) {
          setUnlockKeyFormat(null);
          setUnlockFormatLoadFailed(false);
          setOsUnlock(osState);
        }
      } catch {
        if (!cancelled) {
          setUnlockKeyFormat(null);
          setUnlockFormatLoadFailed(true);
          setOsUnlock(null);
        }
      }
    };
    void loadState();
    return () => {
      cancelled = true;
    };
  }, [authStatus]);

  const handleSetupClick = async (): Promise<void> => {
    if (isActionPending) return;
    if (authStatus !== 'uninitialized') return;
    setFormError('');
    if (setupPassword.length < MIN_APP_PASSWORD_LENGTH) {
      setFormError(t('auth.passwordTooShort', { min: MIN_APP_PASSWORD_LENGTH }));
      return;
    }
    if (setupPassword !== setupPasswordConfirm) {
      setFormError(t('auth.passwordMismatch'));
      return;
    }
    setIsActionPending(true);
    try {
      await window.electronAPI.auth.setup(setupPassword);
      setSetupPassword('');
      setSetupPasswordConfirm('');
      await onAuthStatusChange();
      scheduleRefocusMainWindow();
    } catch (error) {
      console.error('Auth setup failed:', error);
      setFormError(mapAuthErrorMessage(error, t));
    } finally {
      setIsActionPending(false);
    }
  };

  const handleOsSetupClick = async (): Promise<void> => {
    if (isActionPending) return;
    if (authStatus !== 'uninitialized') return;
    setFormError('');
    setIsOsSetupPending(true);
    setIsActionPending(true);
    try {
      await window.electronAPI.auth.setupWithOsUnlock(t('auth.osUnlockSystemPromptReason'));
      setSetupPassword('');
      setSetupPasswordConfirm('');
      await onAuthStatusChange();
      scheduleRefocusMainWindow();
    } catch (error) {
      console.error('OS setup+unlock failed:', error);
      setFormError(mapOsUnlockErrorMessage(error, t));
    } finally {
      setIsOsSetupPending(false);
      setIsActionPending(false);
    }
  };

  const handleContinueWithoutSessionLockClick = async (): Promise<void> => {
    if (isActionPending) return;
    if (authStatus !== 'uninitialized') return;
    setFormError('');
    setIsOptionalSetupPending(true);
    setIsActionPending(true);
    try {
      await window.electronAPI.auth.setupWithoutSessionLock();
      setSetupPassword('');
      setSetupPasswordConfirm('');
      await onAuthStatusChange();
      scheduleRefocusMainWindow();
    } catch (error) {
      console.error('Setup without session lock failed:', error);
      setFormError(mapAuthErrorMessage(error, t));
    } finally {
      setIsOptionalSetupPending(false);
      setIsActionPending(false);
    }
  };

  const handleUnlockClick = async (): Promise<void> => {
    if (isActionPending) return;
    if (authStatus !== 'locked') return;
    if (unlockKeyFormat === 'none') {
      return;
    }
    const osGateActive = osUnlock !== null && osUnlock.enabled && osUnlock.supported;
    if (unlockKeyFormat === 'legacy' && osGateActive) {
      setFormError(t('auth.unlockUseOsInstead'));
      return;
    }
    setFormError('');
    const needsPassword = unlockKeyFormat === 'password';
    if (needsPassword && unlockPassword.length === 0) {
      setFormError(t('auth.passwordRequired'));
      return;
    }
    setIsActionPending(true);
    try {
      await window.electronAPI.auth.unlock(needsPassword ? unlockPassword : undefined);
      setUnlockPassword('');
    } catch (error) {
      console.error('Auth unlock failed:', error);
      setFormError(mapAuthErrorMessage(error, t));
    } finally {
      await onAuthStatusChange();
      setIsActionPending(false);
    }
    try {
      const latest = await window.electronAPI.auth.getStatus();
      if (latest === 'unlocked') {
        setFormError('');
        scheduleRefocusMainWindow();
      }
    } catch {
      /* ignore */
    }
  };

  const handleOsUnlockClick = async (): Promise<void> => {
    if (isActionPending) return;
    if (authStatus !== 'locked') return;
    setFormError('');
    setIsOsUnlockPending(true);
    setIsActionPending(true);
    try {
      await window.electronAPI.auth.unlockWithOs(t('auth.osUnlockSystemPromptReason'));
    } catch (error) {
      console.error('OS unlock failed:', error);
      setFormError(mapOsUnlockErrorMessage(error, t));
    } finally {
      // Always resync: main may have unlocked even if IPC rejected (e.g. focus step threw before fix).
      await onAuthStatusChange();
      setIsOsUnlockPending(false);
      setIsActionPending(false);
    }
    try {
      const latest = await window.electronAPI.auth.getStatus();
      if (latest === 'unlocked') {
        setFormError('');
        scheduleRefocusMainWindow();
      }
    } catch {
      /* ignore */
    }
  };

  if (authStatus === 'unlocked') return null;

  const renderBody = (): React.ReactNode => {
    if (authStatus === null) {
      return (
        <Box sx={layoutSx.authLoadingRow}>
          <Box sx={layoutSx.viewLoadingSpinner} aria-hidden="true" />
          <span>{t('auth.checkingSecurity')}</span>
        </Box>
      );
    }
    if (authStatus === 'uninitialized') {
      return (
        <>
          <Typography component="h1" variant="h5" sx={layoutSx.authCardTitle}>
            {t('auth.setupTitle')}
          </Typography>
          <Typography component="p" sx={layoutSx.authCardDescription}>
            {t('auth.setupDescription', { min: MIN_APP_PASSWORD_LENGTH })}
          </Typography>

          <Typography sx={{ ...layoutSx.authCardProductTagline, mb: 2 }}>
            {t('auth.setupWithoutSessionLockDescription')}
          </Typography>
          <Box sx={{ ...layoutSx.authCardActions, mb: 2 }}>
            <Button
              type="button"
              variant="outlined"
              color="secondary"
              aria-label={t('auth.setupWithoutSessionLockButton')}
              onClick={() => void handleContinueWithoutSessionLockClick()}
              disabled={isActionPending}
            >
              {isOptionalSetupPending
                ? t('common.loading')
                : t('auth.setupWithoutSessionLockButton')}
            </Button>
          </Box>

          <Typography component="p" sx={{ ...layoutSx.authCardProductTagline, mb: 1 }}>
            {t('auth.passwordHint', { min: MIN_APP_PASSWORD_LENGTH })}
          </Typography>

          <Box sx={layoutSx.formGroup}>
            <TextField
              id="auth-setup-password"
              name="auth-setup-password"
              type="password"
              autoComplete="new-password"
              label={t('auth.passwordLabel')}
              value={setupPassword}
              onChange={event => setSetupPassword(event.target.value)}
              onKeyDown={event => {
                if (event.key === 'Enter') {
                  event.preventDefault();
                  void handleSetupClick();
                }
              }}
              inputProps={{ 'aria-label': t('auth.passwordLabel') }}
              fullWidth
              variant="outlined"
              margin="none"
            />
          </Box>
          <Box sx={layoutSx.formGroup}>
            <TextField
              id="auth-setup-password-confirm"
              name="auth-setup-password-confirm"
              type="password"
              autoComplete="new-password"
              label={t('auth.passwordConfirmLabel')}
              value={setupPasswordConfirm}
              onChange={event => setSetupPasswordConfirm(event.target.value)}
              onKeyDown={event => {
                if (event.key === 'Enter') {
                  event.preventDefault();
                  void handleSetupClick();
                }
              }}
              inputProps={{ 'aria-label': t('auth.passwordConfirmLabel') }}
              fullWidth
              variant="outlined"
              margin="none"
            />
          </Box>

          {formError ? (
            <Typography component="p" role="alert" sx={layoutSx.formErrorText}>
              {formError}
            </Typography>
          ) : null}

          <Box sx={layoutSx.authCardActions}>
            <Button
              type="button"
              variant="contained"
              color="primary"
              aria-label={setupLabel}
              onClick={() => void handleSetupClick()}
              disabled={isActionPending}
            >
              {setupLabel}
            </Button>

            {osUnlock?.supported ? (
              <>
                <Typography sx={{ ...layoutSx.authCardProductTagline, mb: 1 }}>
                  {t('auth.setupWithOsDescription')}
                </Typography>
                {isOsSetupPending ? (
                  <Typography
                    sx={{ ...layoutSx.authCardProductTagline, mb: 1 }}
                    role="status"
                    aria-live="polite"
                  >
                    {t('auth.osUnlockWaitingForWindows')}
                  </Typography>
                ) : null}
                <Button
                  type="button"
                  variant="outlined"
                  color="secondary"
                  aria-label={t('auth.setupWithOsButton')}
                  onClick={() => void handleOsSetupClick()}
                  disabled={isActionPending}
                >
                  {t('auth.setupWithOsButton')}
                </Button>
              </>
            ) : null}
          </Box>
        </>
      );
    }
    if (unlockFormatLoadFailed) {
      return (
        <>
          <Typography component="h1" variant="h5" sx={layoutSx.authCardTitle}>
            {t('auth.unlockTitle')}
          </Typography>
          <Typography component="p" sx={layoutSx.authCardDescription}>
            {t('auth.unlockFormatLoadError')}
          </Typography>
          <Box sx={layoutSx.authCardActions}>
            <Button
              type="button"
              variant="contained"
              color="primary"
              onClick={() => void onAuthStatusChange()}
              disabled={isActionPending}
            >
              {t('common.reload')}
            </Button>
          </Box>
        </>
      );
    }
    if (unlockKeyFormat === null) {
      return (
        <Box sx={layoutSx.authLoadingRow}>
          <Box sx={layoutSx.viewLoadingSpinner} aria-hidden="true" />
          <span>{t('auth.checkingSecurity')}</span>
        </Box>
      );
    }
    if (unlockKeyFormat === 'none') {
      return (
        <>
          <Typography component="h1" variant="h5" sx={layoutSx.authCardTitle}>
            {t('auth.unlockTitle')}
          </Typography>
          <Typography component="p" sx={layoutSx.authCardDescription}>
            {t('auth.unlockKeyStorageUnknown')}
          </Typography>
          <Box sx={layoutSx.authCardActions}>
            <Button
              type="button"
              variant="contained"
              color="primary"
              onClick={() => void onAuthStatusChange()}
              disabled={isActionPending}
            >
              {t('common.reload')}
            </Button>
          </Box>
        </>
      );
    }
    const osGateActive = Boolean(osUnlock?.enabled && osUnlock.supported);
    const showLegacyImmediateUnlock = unlockKeyFormat === 'legacy' && !osGateActive;
    const showPrimaryUnlock = unlockKeyFormat === 'password' || showLegacyImmediateUnlock;
    const description =
      unlockKeyFormat === 'password'
        ? t('auth.unlockDescriptionPassword')
        : osGateActive
          ? t('auth.unlockDescriptionLegacyOsGate')
          : t('auth.unlockDescriptionLegacy');
    return (
      <>
        <Typography component="h1" variant="h5" sx={layoutSx.authCardTitle}>
          {t('auth.unlockTitle')}
        </Typography>
        <Typography component="p" sx={layoutSx.authCardDescription}>
          {description}
        </Typography>
        {osUnlock?.enabled && osUnlock.supported ? (
          <Typography sx={{ ...layoutSx.authCardProductTagline, mb: 2 }}>
            {unlockKeyFormat === 'password'
              ? t('auth.unlockWithOsOrPassword')
              : t('auth.unlockWithOsOnlyLegacy')}
          </Typography>
        ) : null}
        {unlockKeyFormat === 'password' ? (
          <Box sx={layoutSx.formGroup}>
            <TextField
              id="auth-unlock-password"
              name="auth-unlock-password"
              type="password"
              autoComplete="current-password"
              label={t('auth.passwordLabel')}
              value={unlockPassword}
              onChange={event => setUnlockPassword(event.target.value)}
              onKeyDown={event => {
                if (event.key === 'Enter') void handleUnlockClick();
              }}
              inputProps={{ 'aria-label': t('auth.passwordLabel') }}
              fullWidth
              variant="outlined"
              margin="none"
            />
          </Box>
        ) : null}
        {formError ? (
          <Typography component="p" role="alert" sx={{ ...layoutSx.formErrorText, mb: 2 }}>
            {formError}
          </Typography>
        ) : null}
        {isOsUnlockPending ? (
          <Typography
            sx={{ ...layoutSx.authCardProductTagline, mb: 2 }}
            role="status"
            aria-live="polite"
          >
            {t('auth.osUnlockWaitingForWindows')}
          </Typography>
        ) : null}
        <Box sx={{ ...layoutSx.authCardActions, gap: 1.5 }}>
          {osUnlock?.enabled && osUnlock.supported ? (
            <Button
              type="button"
              variant={showPrimaryUnlock ? 'outlined' : 'contained'}
              color={showPrimaryUnlock ? 'secondary' : 'primary'}
              aria-label={t('auth.unlockWithOsButton')}
              onClick={() => void handleOsUnlockClick()}
              disabled={isActionPending}
            >
              {t('auth.unlockWithOsButton')}
            </Button>
          ) : null}
          {showPrimaryUnlock ? (
            <Button
              type="button"
              variant="contained"
              color="primary"
              aria-label={unlockLabel}
              onClick={() => void handleUnlockClick()}
              disabled={isActionPending}
            >
              {unlockLabel}
            </Button>
          ) : null}
        </Box>
      </>
    );
  };

  return (
    <Box sx={layoutSx.authShell} aria-label={t('auth.ariaLabel')}>
      <Paper component="article" elevation={3} sx={layoutSx.authCard}>
        <Box
          sx={{
            ...layoutSx.authCardBrand,
            flexDirection: 'column',
            alignItems: 'center',
            gap: 0.75,
          }}
        >
          <Box
            component="img"
            src={appLogo}
            alt=""
            aria-hidden="true"
            sx={{
              height: 112,
              width: 112,
              flexShrink: 0,
              borderRadius: 'var(--radius-lg)',
              bgcolor: 'rgba(255,255,255,0.92)',
              p: 0,
              objectFit: 'cover',
              boxShadow: '0 2px 8px rgba(0,0,0,0.2)',
            }}
          />
          <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 0.5 }}>
            <Typography sx={{ ...layoutSx.authCardProductName, textAlign: 'center' }}>
              {t('app.productName')}
            </Typography>
            <Typography sx={{ ...layoutSx.authCardProductTagline, textAlign: 'center' }}>
              {t('app.tagline')}
            </Typography>
          </Box>
        </Box>
        {renderBody()}
      </Paper>
    </Box>
  );
};

export default AuthView;
