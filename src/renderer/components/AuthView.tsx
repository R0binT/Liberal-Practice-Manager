import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

import {
  AUTH_CARD,
  AUTH_CARD_ACTIONS,
  AUTH_CARD_BRAND,
  AUTH_CARD_DESCRIPTION,
  AUTH_CARD_MARK,
  AUTH_CARD_PRODUCT_NAME,
  AUTH_CARD_PRODUCT_TAGLINE,
  AUTH_CARD_TITLE,
  AUTH_SHELL,
  AUTH_LOADING_ROW,
  FORM_ERROR_TEXT,
  VIEW_LOADING_SPINNER,
} from '@/lib/layout-classes';
import { cn } from '@/lib/utils';

import { MIN_APP_PASSWORD_LENGTH } from '../../shared/types';

import { Button, FormInput } from './shared';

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
        <div className={AUTH_LOADING_ROW}>
          <div className={VIEW_LOADING_SPINNER} aria-hidden="true" />
          <span>{t('auth.checkingSecurity')}</span>
        </div>
      );
    }
    if (authStatus === 'uninitialized') {
      return (
        <>
          <h1 className={AUTH_CARD_TITLE}>{t('auth.setupTitle')}</h1>
          <p className={AUTH_CARD_DESCRIPTION}>
            {t('auth.setupDescription', { min: MIN_APP_PASSWORD_LENGTH })}
          </p>

          <FormInput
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
            aria-label={t('auth.passwordLabel')}
          />
          <p className={cn(AUTH_CARD_PRODUCT_TAGLINE, '-mt-2 mb-4')}>
            {t('auth.passwordHint', { min: MIN_APP_PASSWORD_LENGTH })}
          </p>

          <FormInput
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
            aria-label={t('auth.passwordConfirmLabel')}
          />

          {formError ? (
            <p className={FORM_ERROR_TEXT} role="alert">
              {formError}
            </p>
          ) : null}

          <div className={AUTH_CARD_ACTIONS}>
            <Button
              type="button"
              variant="primary"
              aria-label={setupLabel}
              onClick={() => void handleSetupClick()}
              disabled={isActionPending}
            >
              {setupLabel}
            </Button>

            {osUnlock?.supported ? (
              <>
                <p className={cn(AUTH_CARD_PRODUCT_TAGLINE, 'mb-2')}>
                  {t('auth.setupWithOsDescription')}
                </p>
                {isOsSetupPending ? (
                  <p
                    className={cn(AUTH_CARD_PRODUCT_TAGLINE, 'mb-2')}
                    role="status"
                    aria-live="polite"
                  >
                    {t('auth.osUnlockWaitingForWindows')}
                  </p>
                ) : null}
                <Button
                  type="button"
                  variant="secondary"
                  aria-label={t('auth.setupWithOsButton')}
                  onClick={() => void handleOsSetupClick()}
                  disabled={isActionPending}
                >
                  {t('auth.setupWithOsButton')}
                </Button>
              </>
            ) : null}
          </div>
        </>
      );
    }
    if (unlockFormatLoadFailed) {
      return (
        <>
          <h1 className={AUTH_CARD_TITLE}>{t('auth.unlockTitle')}</h1>
          <p className={AUTH_CARD_DESCRIPTION}>{t('auth.unlockFormatLoadError')}</p>
          <div className={AUTH_CARD_ACTIONS}>
            <Button
              type="button"
              variant="primary"
              onClick={() => void onAuthStatusChange()}
              disabled={isActionPending}
            >
              {t('common.reload')}
            </Button>
          </div>
        </>
      );
    }
    if (unlockKeyFormat === null) {
      return (
        <div className={AUTH_LOADING_ROW}>
          <div className={VIEW_LOADING_SPINNER} aria-hidden="true" />
          <span>{t('auth.checkingSecurity')}</span>
        </div>
      );
    }
    if (unlockKeyFormat === 'none') {
      return (
        <>
          <h1 className={AUTH_CARD_TITLE}>{t('auth.unlockTitle')}</h1>
          <p className={AUTH_CARD_DESCRIPTION}>{t('auth.unlockKeyStorageUnknown')}</p>
          <div className={AUTH_CARD_ACTIONS}>
            <Button
              type="button"
              variant="primary"
              onClick={() => void onAuthStatusChange()}
              disabled={isActionPending}
            >
              {t('common.reload')}
            </Button>
          </div>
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
        <h1 className={AUTH_CARD_TITLE}>{t('auth.unlockTitle')}</h1>
        <p className={AUTH_CARD_DESCRIPTION}>{description}</p>
        {osUnlock?.enabled && osUnlock.supported ? (
          <p className={cn(AUTH_CARD_PRODUCT_TAGLINE, 'mb-4')}>
            {unlockKeyFormat === 'password'
              ? t('auth.unlockWithOsOrPassword')
              : t('auth.unlockWithOsOnlyLegacy')}
          </p>
        ) : null}
        {unlockKeyFormat === 'password' ? (
          <FormInput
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
            aria-label={t('auth.passwordLabel')}
          />
        ) : null}
        {formError ? (
          <p className={cn(FORM_ERROR_TEXT, 'mb-4')} role="alert">
            {formError}
          </p>
        ) : null}
        {isOsUnlockPending ? (
          <p className={cn(AUTH_CARD_PRODUCT_TAGLINE, 'mb-4')} role="status" aria-live="polite">
            {t('auth.osUnlockWaitingForWindows')}
          </p>
        ) : null}
        <div className={cn(AUTH_CARD_ACTIONS, 'gap-3')}>
          {osUnlock?.enabled && osUnlock.supported ? (
            <Button
              type="button"
              variant={showPrimaryUnlock ? 'secondary' : 'primary'}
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
              variant="primary"
              aria-label={unlockLabel}
              onClick={() => void handleUnlockClick()}
              disabled={isActionPending}
            >
              {unlockLabel}
            </Button>
          ) : null}
        </div>
      </>
    );
  };

  return (
    <div className={AUTH_SHELL} aria-label={t('auth.ariaLabel')}>
      <article className={AUTH_CARD}>
        <div className={AUTH_CARD_BRAND}>
          <div className={AUTH_CARD_MARK} aria-hidden="true" />
          <div>
            <p className={AUTH_CARD_PRODUCT_NAME}>{t('app.productName')}</p>
            <p className={AUTH_CARD_PRODUCT_TAGLINE}>{t('app.tagline')}</p>
          </div>
        </div>
        {renderBody()}
      </article>
    </div>
  );
};

export default AuthView;
