import React, { useState, useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';

import type { Practitioner } from '../../shared/types';
import { useNotificationContext } from '../contexts/NotificationContext';

interface AddressSuggestion {
  label: string;
  value: {
    address: string;
    postalCode: string;
    city: string;
  };
}

/** API Adresse (data.gouv.fr) feature shape */
interface AdresseApiFeature {
  properties: {
    label?: string;
    name?: string;
    postcode?: string;
    city?: string;
  };
}

const PractitionerView: React.FC = () => {
  const { t } = useTranslation();
  const { showSuccess, showError } = useNotificationContext();
  const [formData, setFormData] = useState<Partial<Practitioner>>({
    name: '',
    title: '',
    address: '',
    postalCode: '',
    city: '',
    phone: '',
    email: '',
    siret: '',
    adeli: '',
  });
  const [signaturePreview, setSignaturePreview] = useState<string>('');
  const [addressSuggestions, setAddressSuggestions] = useState<AddressSuggestion[]>([]);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [isLoadingAddress, setIsLoadingAddress] = useState(false);
  const addressInputRef = useRef<HTMLInputElement>(null);
  const suggestionsRef = useRef<HTMLDivElement>(null);

  // Email configuration state
  const [emailConnected, setEmailConnected] = useState(false);
  const [emailAddress, setEmailAddress] = useState('');
  const [isConnectingEmail, setIsConnectingEmail] = useState(false);
  const [isTestingEmail, setIsTestingEmail] = useState(false);
  const [oauthConfigured, setOauthConfigured] = useState(true);

  useEffect(() => {
    loadPractitionerData();
    loadEmailConfig();
  }, []);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (
        suggestionsRef.current &&
        !suggestionsRef.current.contains(event.target as Node) &&
        addressInputRef.current &&
        !addressInputRef.current.contains(event.target as Node)
      ) {
        setShowSuggestions(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, []);

  const loadPractitionerData = async () => {
    try {
      const practitioner = await window.electronAPI.practitioner.get();
      if (practitioner) {
        setFormData({
          name: practitioner.name || '',
          title: practitioner.title || '',
          address: practitioner.address || '',
          postalCode: practitioner.postalCode || '',
          city: practitioner.city || '',
          phone: practitioner.phone || '',
          email: practitioner.email || '',
          siret: practitioner.siret || '',
          adeli: practitioner.adeli || '',
        });

        if (practitioner.signaturePath) {
          try {
            const signatureData = await window.electronAPI.practitioner.getSignature();
            if (signatureData) {
              setSignaturePreview(signatureData);
            }
          } catch (error) {
            console.error('Error loading signature:', error);
          }
        }
      }
    } catch (error) {
      console.error('Error loading practitioner data:', error);
    }
  };

  const loadEmailConfig = async () => {
    try {
      const config = await window.electronAPI.email.getConfig();
      if (config) {
        setEmailConnected(config.connected);
        setEmailAddress(config.email || '');
        setOauthConfigured(config.oauthConfigured !== false);
      }
    } catch (error) {
      console.error('Error loading email config:', error);
    }
  };

  const handleConnectGmail = async () => {
    setIsConnectingEmail(true);
    try {
      const result = await window.electronAPI.email.connect();
      if (result.success && result.email) {
        showSuccess(t('email.connectSuccess', { email: result.email }));
        setEmailConnected(true);
        setEmailAddress(result.email);
      } else {
        showError(t('email.connectError', { error: result.error || '' }));
      }
    } catch (error) {
      console.error('Error connecting Gmail:', error);
      showError(t('email.connectError', { error: String(error) }));
    } finally {
      setIsConnectingEmail(false);
    }
  };

  const handleDisconnectGmail = async () => {
    try {
      const result = await window.electronAPI.email.disconnect();
      if (result.success) {
        showSuccess(t('email.disconnectSuccess'));
        setEmailConnected(false);
        setEmailAddress('');
      } else {
        showError(t('email.disconnectError'));
      }
    } catch (error) {
      console.error('Error disconnecting Gmail:', error);
      showError(t('email.disconnectError'));
    }
  };

  const handleTestEmail = async () => {
    setIsTestingEmail(true);
    try {
      const result = await window.electronAPI.email.test();
      if (result.success) {
        showSuccess(t('email.testSuccess'));
      } else {
        showError(t('email.testError', { error: result.error || '' }));
      }
    } catch (error) {
      console.error('Error testing email:', error);
      showError(t('email.testError', { error: String(error) }));
    } finally {
      setIsTestingEmail(false);
    }
  };

  const fetchAddressSuggestions = async (query: string) => {
    if (query.length < 3) {
      setAddressSuggestions([]);
      setShowSuggestions(false);
      return;
    }

    setIsLoadingAddress(true);
    try {
      const response = await fetch(
        `https://api-adresse.data.gouv.fr/search/?q=${encodeURIComponent(query)}&limit=5`
      );
      const data = await response.json();

      const suggestions: AddressSuggestion[] = (data.features as AdresseApiFeature[]).map(
        feature => {
          const props = feature.properties;
          return {
            label: props.label ?? '',
            value: {
              address: props.name ?? '',
              postalCode: props.postcode ?? '',
              city: props.city ?? '',
            },
          };
        }
      );

      setAddressSuggestions(suggestions);
      setShowSuggestions(suggestions.length > 0);
    } catch (error) {
      console.error('Error fetching address suggestions:', error);
      setAddressSuggestions([]);
      setShowSuggestions(false);
    } finally {
      setIsLoadingAddress(false);
    }
  };

  const handleAddressChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value;
    setFormData(prev => ({
      ...prev,
      address: value,
    }));
    fetchAddressSuggestions(value);
  };

  const handleAddressSelect = (suggestion: AddressSuggestion) => {
    setFormData(prev => ({
      ...prev,
      address: suggestion.value.address,
      postalCode: suggestion.value.postalCode,
      city: suggestion.value.city,
    }));
    setShowSuggestions(false);
    setAddressSuggestions([]);
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    setFormData(prev => ({
      ...prev,
      [name]: value || undefined,
    }));
  };

  const handleSignatureChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = event => {
        const result = event.target?.result as string;
        setSignaturePreview(result);
      };
      reader.readAsDataURL(file);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const practitionerData: Partial<Practitioner> = {
      name: formData.name || undefined,
      title: formData.title || undefined,
      address: formData.address || undefined,
      postalCode: formData.postalCode || undefined,
      city: formData.city || undefined,
      phone: formData.phone || undefined,
      email: formData.email || undefined,
      siret: formData.siret || undefined,
      adeli: formData.adeli || undefined,
    };

    const signatureData =
      signaturePreview && signaturePreview.startsWith('data:') ? signaturePreview : undefined;

    try {
      await window.electronAPI.practitioner.update(practitionerData, signatureData);
      showSuccess(t('practitioner.saveSuccess'));
    } catch (error) {
      console.error('Error saving practitioner:', error);
      showError(t('practitioner.saveError'));
    }
  };

  return (
    <div className="view active">
      <div className="view-header">
        <div>
          <h2>{t('practitioner.title')}</h2>
          <p
            style={{
              color: 'var(--color-text-secondary)',
              marginTop: '0.5rem',
              fontSize: '0.95rem',
            }}
          >
            {t('practitioner.description')}
          </p>
        </div>
      </div>

      <form className="form practitioner-form form--page-bg" onSubmit={handleSubmit}>
        {/* Personal Information Section */}
        <div className="form-section">
          <h3 className="form-section-title">{t('practitioner.personalInfo')}</h3>
          <div className="form-group">
            <label htmlFor="practitioner-name">{t('practitioner.fullName')} *</label>
            <input
              type="text"
              id="practitioner-name"
              name="name"
              value={formData.name || ''}
              onChange={handleChange}
              placeholder={t('practitioner.fullNamePlaceholder')}
              required
            />
          </div>
          <div className="form-group">
            <label htmlFor="practitioner-title">{t('practitioner.professionalTitle')}</label>
            <input
              type="text"
              id="practitioner-title"
              name="title"
              value={formData.title || ''}
              onChange={handleChange}
              placeholder={t('practitioner.professionalTitlePlaceholder')}
            />
          </div>
        </div>

        {/* Address Section */}
        <div className="form-section">
          <h3 className="form-section-title">{t('practitioner.address')}</h3>
          <div className="form-group">
            <label htmlFor="practitioner-address">{t('practitioner.address')}</label>
            <div style={{ position: 'relative' }}>
              <input
                ref={addressInputRef}
                type="text"
                id="practitioner-address"
                name="address"
                value={formData.address || ''}
                onChange={handleAddressChange}
                onFocus={() => {
                  if (addressSuggestions.length > 0) {
                    setShowSuggestions(true);
                  }
                }}
                placeholder={t('practitioner.addressPlaceholder')}
                style={{ paddingRight: isLoadingAddress ? '2.5rem' : '0.75rem' }}
              />
              {isLoadingAddress && (
                <span
                  style={{
                    position: 'absolute',
                    right: '0.75rem',
                    top: '50%',
                    transform: 'translateY(-50%)',
                    color: 'var(--color-text-secondary)',
                  }}
                >
                  ⌛
                </span>
              )}
              {showSuggestions && addressSuggestions.length > 0 && (
                <div ref={suggestionsRef} className="address-suggestions">
                  {addressSuggestions.map((suggestion, index) => (
                    <div
                      key={index}
                      className="address-suggestion-item"
                      onClick={() => handleAddressSelect(suggestion)}
                    >
                      <span className="address-suggestion-icon">📍</span>
                      <span>{suggestion.label}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
          <div className="form-row">
            <div className="form-group">
              <label htmlFor="practitioner-postal-code">{t('practitioner.postalCode')}</label>
              <input
                type="text"
                id="practitioner-postal-code"
                name="postalCode"
                value={formData.postalCode || ''}
                onChange={handleChange}
                placeholder={t('practitioner.postalCodePlaceholder')}
              />
            </div>
            <div className="form-group">
              <label htmlFor="practitioner-city">{t('practitioner.city')}</label>
              <input
                type="text"
                id="practitioner-city"
                name="city"
                value={formData.city || ''}
                onChange={handleChange}
                placeholder={t('practitioner.cityPlaceholder')}
              />
            </div>
          </div>
        </div>

        {/* Contact Information Section */}
        <div className="form-section">
          <h3 className="form-section-title">{t('practitioner.contact')}</h3>
          <div className="form-row">
            <div className="form-group">
              <label htmlFor="practitioner-phone">{t('practitioner.phone')}</label>
              <input
                type="tel"
                id="practitioner-phone"
                name="phone"
                value={formData.phone || ''}
                onChange={handleChange}
                placeholder={t('practitioner.phonePlaceholder')}
              />
            </div>
            <div className="form-group">
              <label htmlFor="practitioner-email">{t('practitioner.email')}</label>
              <input
                type="email"
                id="practitioner-email"
                name="email"
                value={formData.email || ''}
                onChange={handleChange}
                placeholder={t('practitioner.emailPlaceholder')}
              />
            </div>
          </div>
        </div>

        {/* Professional Information Section */}
        <div className="form-section">
          <h3 className="form-section-title">{t('practitioner.professionalInfo')}</h3>
          <div className="form-row">
            <div className="form-group">
              <label htmlFor="practitioner-siret">{t('practitioner.siret')}</label>
              <input
                type="text"
                id="practitioner-siret"
                name="siret"
                value={formData.siret || ''}
                onChange={handleChange}
                placeholder={t('practitioner.siretPlaceholder')}
              />
            </div>
            <div className="form-group">
              <label htmlFor="practitioner-adeli">{t('practitioner.adeli')}</label>
              <input
                type="text"
                id="practitioner-adeli"
                name="adeli"
                value={formData.adeli || ''}
                onChange={handleChange}
                placeholder={t('practitioner.adeliPlaceholder')}
              />
            </div>
          </div>
        </div>

        {/* Signature Section */}
        <div className="form-section">
          <h3 className="form-section-title">{t('practitioner.signature')}</h3>
          <div className="form-group">
            <label htmlFor="practitioner-signature">{t('practitioner.signatureImage')}</label>
            <div className="signature-upload-container">
              <div className="signature-input-wrapper">
                <input
                  type="file"
                  id="practitioner-signature"
                  name="signature"
                  accept="image/*"
                  onChange={handleSignatureChange}
                />
                <label htmlFor="practitioner-signature" className="signature-upload-label">
                  {signaturePreview
                    ? `📝 ${t('practitioner.changeSignature')}`
                    : `📤 ${t('practitioner.chooseImage')}`}
                </label>
              </div>
              {signaturePreview && (
                <div className="signature-preview">
                  <img src={signaturePreview} alt="Signature preview" />
                  <button
                    type="button"
                    className="btn btn-secondary btn-small"
                    onClick={() => {
                      setSignaturePreview('');
                      const fileInput = document.getElementById(
                        'practitioner-signature'
                      ) as HTMLInputElement;
                      if (fileInput) {
                        fileInput.value = '';
                      }
                    }}
                  >
                    {t('common.delete')}
                  </button>
                </div>
              )}
            </div>
            <small
              style={{
                color: 'var(--color-text-secondary)',
                display: 'block',
                marginTop: '0.5rem',
              }}
            >
              {t('practitioner.signatureFormats')}
            </small>
          </div>
        </div>

        <div className="form-actions">
          <button type="submit" className="btn btn-primary">
            💾 {t('practitioner.saveInfo')}
          </button>
        </div>
      </form>

      {/* Email Configuration Section - separate from practitioner form */}
      <div className="form form--page-bg" style={{ marginTop: '2rem' }}>
        <div className="form-section">
          <h3 className="form-section-title">{t('email.configTitle')}</h3>
          <p
            style={{
              color: 'var(--color-text-secondary)',
              fontSize: '0.9rem',
              marginBottom: '1rem',
            }}
          >
            {t('email.configDescription')}
          </p>

          {emailConnected ? (
            <>
              <div className="email-config-status email-config-status--active">
                ✓ {t('email.configActive', { email: emailAddress })}
              </div>
              <p
                style={{
                  color: 'var(--color-text-secondary)',
                  fontSize: '0.8rem',
                  marginTop: '0.5rem',
                  marginBottom: 0,
                }}
              >
                {t('email.signatureHint')}
              </p>

              <div className="form-actions" style={{ gap: '0.75rem' }}>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={handleTestEmail}
                  disabled={isTestingEmail}
                >
                  {isTestingEmail ? t('email.testing') : t('email.testConnection')}
                </button>
                <button type="button" className="btn btn-danger" onClick={handleDisconnectGmail}>
                  {t('email.disconnect')}
                </button>
              </div>
            </>
          ) : (
            <>
              {!oauthConfigured && (
                <div
                  className="email-config-status email-config-status--warning"
                  style={{ marginBottom: '1rem' }}
                >
                  {t('email.oauthNotConfigured')}
                </div>
              )}
              <div className="form-actions">
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={handleConnectGmail}
                  disabled={isConnectingEmail || !oauthConfigured}
                >
                  {isConnectingEmail ? t('email.connecting') : t('email.connectGmail')}
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};

export default PractitionerView;
