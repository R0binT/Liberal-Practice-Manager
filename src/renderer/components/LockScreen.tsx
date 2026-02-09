import React, { useState, useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';

import type { AuthType } from '../../shared/types';
import '../styles/lockscreen.css';

interface LockScreenProps {
  onUnlock: () => void;
}

const LockScreen: React.FC<LockScreenProps> = ({ onUnlock }) => {
  const { t } = useTranslation();
  const [isSetup, setIsSetup] = useState<boolean | null>(null); // null = loading
  const [authType, setAuthType] = useState<AuthType>('password');
  const [credential, setCredential] = useState('');
  const [confirmCredential, setConfirmCredential] = useState('');
  const [selectedType, setSelectedType] = useState<AuthType>('password');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [showForgotInfo, setShowForgotInfo] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    checkAuthSetup();
  }, []);

  useEffect(() => {
    // Auto-focus the input field
    if (isSetup !== null && inputRef.current) {
      inputRef.current.focus();
    }
  }, [isSetup]);

  const checkAuthSetup = async () => {
    try {
      const status = await window.electronAPI.auth.isSetup();
      setIsSetup(status.configured);
      if (status.type) {
        setAuthType(status.type);
      }
    } catch {
      // If auth check fails, assume not setup
      setIsSetup(false);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      const result = await window.electronAPI.auth.verify({ credential });
      if (result.success) {
        onUnlock();
      } else {
        setError(t('auth.invalidCredentials'));
        setCredential('');
        inputRef.current?.focus();
      }
    } catch {
      setError(t('auth.loginError'));
    } finally {
      setLoading(false);
    }
  };

  const handleSetup = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    // Validate
    if (selectedType === 'password') {
      if (credential.length < 8) {
        setError(t('auth.passwordTooShort'));
        return;
      }
    } else {
      if (credential.length < 4 || credential.length > 6 || !/^\d+$/.test(credential)) {
        setError(t('auth.pinInvalid'));
        return;
      }
    }

    if (credential !== confirmCredential) {
      setError(t('auth.credentialsMismatch'));
      return;
    }

    setLoading(true);
    try {
      const result = await window.electronAPI.auth.setup({
        type: selectedType,
        credential,
      });
      if (result.success) {
        onUnlock();
      } else {
        setError(result.error || t('auth.setupError'));
      }
    } catch {
      setError(t('auth.setupError'));
    } finally {
      setLoading(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      if (isSetup) {
        handleLogin(e);
      } else {
        handleSetup(e);
      }
    }
  };

  if (isSetup === null) {
    return (
      <div className="lock-screen">
        <div className="lock-screen-container">
          <div className="lock-screen-loading">{t('common.loading')}</div>
        </div>
      </div>
    );
  }

  // Setup form (first time)
  if (!isSetup) {
    return (
      <div className="lock-screen">
        <div className="lock-screen-container">
          <div className="lock-screen-icon">🔒</div>
          <h1 className="lock-screen-title">{t('auth.setupTitle')}</h1>
          <p className="lock-screen-description">{t('auth.setupDescription')}</p>

          <form onSubmit={handleSetup} className="lock-screen-form">
            <div className="lock-screen-type-selector">
              <label className={`lock-screen-type-option ${selectedType === 'password' ? 'active' : ''}`}>
                <input
                  type="radio"
                  name="authType"
                  value="password"
                  checked={selectedType === 'password'}
                  onChange={() => { setSelectedType('password'); setCredential(''); setConfirmCredential(''); setError(''); }}
                />
                <span>{t('auth.typePassword')}</span>
              </label>
              <label className={`lock-screen-type-option ${selectedType === 'pin' ? 'active' : ''}`}>
                <input
                  type="radio"
                  name="authType"
                  value="pin"
                  checked={selectedType === 'pin'}
                  onChange={() => { setSelectedType('pin'); setCredential(''); setConfirmCredential(''); setError(''); }}
                />
                <span>{t('auth.typePin')}</span>
              </label>
            </div>

            <div className="lock-screen-field">
              <label htmlFor="credential">
                {selectedType === 'password' ? t('auth.password') : t('auth.pin')}
              </label>
              <input
                ref={inputRef}
                id="credential"
                type={selectedType === 'pin' ? 'tel' : 'password'}
                value={credential}
                onChange={e => setCredential(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder={selectedType === 'password' ? t('auth.passwordPlaceholder') : t('auth.pinPlaceholder')}
                maxLength={selectedType === 'pin' ? 6 : undefined}
                autoFocus
              />
            </div>

            <div className="lock-screen-field">
              <label htmlFor="confirmCredential">
                {t('auth.confirm')}
              </label>
              <input
                id="confirmCredential"
                type={selectedType === 'pin' ? 'tel' : 'password'}
                value={confirmCredential}
                onChange={e => setConfirmCredential(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder={t('auth.confirmPlaceholder')}
                maxLength={selectedType === 'pin' ? 6 : undefined}
              />
            </div>

            {error && <div className="lock-screen-error">{error}</div>}

            <p className="lock-screen-warning">{t('auth.setupWarning')}</p>

            <button
              type="submit"
              className="btn btn-primary lock-screen-submit"
              disabled={loading || !credential || !confirmCredential}
            >
              {loading ? t('common.loading') : t('auth.setupButton')}
            </button>
          </form>
        </div>
      </div>
    );
  }

  // Login form
  return (
    <div className="lock-screen">
      <div className="lock-screen-container">
        <div className="lock-screen-icon">🔒</div>
        <h1 className="lock-screen-title">{t('auth.loginTitle')}</h1>
        <p className="lock-screen-description">
          {authType === 'password' ? t('auth.enterPassword') : t('auth.enterPin')}
        </p>

        <form onSubmit={handleLogin} className="lock-screen-form">
          <div className="lock-screen-field">
            <input
              ref={inputRef}
              type={authType === 'pin' ? 'tel' : 'password'}
              value={credential}
              onChange={e => setCredential(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder={authType === 'password' ? t('auth.passwordPlaceholder') : t('auth.pinPlaceholder')}
              maxLength={authType === 'pin' ? 6 : undefined}
              autoFocus
            />
          </div>

          {error && <div className="lock-screen-error">{error}</div>}

          <button
            type="submit"
            className="btn btn-primary lock-screen-submit"
            disabled={loading || !credential}
          >
            {loading ? t('common.loading') : t('auth.unlock')}
          </button>
        </form>

        <button
          type="button"
          className="lock-screen-forgot"
          onClick={() => setShowForgotInfo(!showForgotInfo)}
        >
          {t('auth.forgotCredentials')}
        </button>

        {showForgotInfo && (
          <div className="lock-screen-forgot-info">
            <p>{t('auth.forgotInfo')}</p>
          </div>
        )}
      </div>
    </div>
  );
};

export default LockScreen;
