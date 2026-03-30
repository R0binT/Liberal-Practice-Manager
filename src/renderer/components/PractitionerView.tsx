import React, { useState, useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';

import {
  ADDRESS_SUGGESTION_ICON,
  ADDRESS_SUGGESTION_ITEM,
  ADDRESS_SUGGESTIONS,
  FORM_ACTIONS,
  FORM_CARD,
  FORM_CONTROL,
  FORM_GROUP,
  FORM_PAGE_BG,
  FORM_ROW,
  FORM_SECTION,
  FORM_SECTION_TITLE,
  PRACTITIONER_FORM,
  SIGNATURE_INPUT_WRAPPER,
  SIGNATURE_PREVIEW,
  SIGNATURE_PREVIEW_IMG,
  SIGNATURE_UPLOAD_CONTAINER,
  SIGNATURE_UPLOAD_LABEL,
  VIEW_HEADER,
  VIEW_HEADER_TITLE,
  VIEW_SHELL,
} from '@/lib/layout-classes';
import { cn } from '@/lib/utils';

import type { Practitioner } from '../../shared/types';
import { useNotificationContext } from '../contexts/NotificationContext';

import { Button } from './shared';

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

  useEffect(() => {
    loadPractitionerData();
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
    <div className={VIEW_SHELL}>
      <div className={VIEW_HEADER}>
        <div>
          <h2 className={VIEW_HEADER_TITLE}>{t('practitioner.title')}</h2>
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

      <form
        className={cn(FORM_CARD, 'w-full max-w-full', FORM_PAGE_BG, PRACTITIONER_FORM)}
        onSubmit={handleSubmit}
      >
        {/* Personal Information Section */}
        <div className={FORM_SECTION}>
          <h3 className={FORM_SECTION_TITLE}>{t('practitioner.personalInfo')}</h3>
          <div className={FORM_GROUP}>
            <label htmlFor="practitioner-name">{t('practitioner.fullName')} *</label>
            <input
              type="text"
              id="practitioner-name"
              name="name"
              value={formData.name || ''}
              onChange={handleChange}
              placeholder={t('practitioner.fullNamePlaceholder')}
              className={FORM_CONTROL}
              required
            />
          </div>
          <div className={FORM_GROUP}>
            <label htmlFor="practitioner-title">{t('practitioner.professionalTitle')}</label>
            <input
              type="text"
              id="practitioner-title"
              name="title"
              value={formData.title || ''}
              onChange={handleChange}
              placeholder={t('practitioner.professionalTitlePlaceholder')}
              className={FORM_CONTROL}
            />
          </div>
        </div>

        {/* Address Section */}
        <div className={FORM_SECTION}>
          <h3 className={FORM_SECTION_TITLE}>{t('practitioner.address')}</h3>
          <div className={FORM_GROUP}>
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
                className={cn(FORM_CONTROL, isLoadingAddress && 'pr-10')}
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
                <div ref={suggestionsRef} className={ADDRESS_SUGGESTIONS}>
                  {addressSuggestions.map((suggestion, index) => (
                    <div
                      key={suggestion.label ? `addr-${suggestion.label}-${index}` : `addr-${index}`}
                      className={ADDRESS_SUGGESTION_ITEM}
                      onClick={() => handleAddressSelect(suggestion)}
                    >
                      <span className={ADDRESS_SUGGESTION_ICON}>📍</span>
                      <span>{suggestion.label}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
          <div className={FORM_ROW}>
            <div className={FORM_GROUP}>
              <label htmlFor="practitioner-postal-code">{t('practitioner.postalCode')}</label>
              <input
                type="text"
                id="practitioner-postal-code"
                name="postalCode"
                value={formData.postalCode || ''}
                onChange={handleChange}
                placeholder={t('practitioner.postalCodePlaceholder')}
                className={FORM_CONTROL}
              />
            </div>
            <div className={FORM_GROUP}>
              <label htmlFor="practitioner-city">{t('practitioner.city')}</label>
              <input
                type="text"
                id="practitioner-city"
                name="city"
                value={formData.city || ''}
                onChange={handleChange}
                placeholder={t('practitioner.cityPlaceholder')}
                className={FORM_CONTROL}
              />
            </div>
          </div>
        </div>

        {/* Contact Information Section */}
        <div className={FORM_SECTION}>
          <h3 className={FORM_SECTION_TITLE}>{t('practitioner.contact')}</h3>
          <div className={FORM_ROW}>
            <div className={FORM_GROUP}>
              <label htmlFor="practitioner-phone">{t('practitioner.phone')}</label>
              <input
                type="tel"
                id="practitioner-phone"
                name="phone"
                value={formData.phone || ''}
                onChange={handleChange}
                placeholder={t('practitioner.phonePlaceholder')}
                className={FORM_CONTROL}
              />
            </div>
            <div className={FORM_GROUP}>
              <label htmlFor="practitioner-email">{t('practitioner.email')}</label>
              <input
                type="email"
                id="practitioner-email"
                name="email"
                value={formData.email || ''}
                onChange={handleChange}
                placeholder={t('practitioner.emailPlaceholder')}
                className={FORM_CONTROL}
              />
            </div>
          </div>
        </div>

        {/* Professional Information Section */}
        <div className={FORM_SECTION}>
          <h3 className={FORM_SECTION_TITLE}>{t('practitioner.professionalInfo')}</h3>
          <div className={FORM_ROW}>
            <div className={FORM_GROUP}>
              <label htmlFor="practitioner-siret">{t('practitioner.siret')}</label>
              <input
                type="text"
                id="practitioner-siret"
                name="siret"
                value={formData.siret || ''}
                onChange={handleChange}
                placeholder={t('practitioner.siretPlaceholder')}
                className={FORM_CONTROL}
              />
            </div>
            <div className={FORM_GROUP}>
              <label htmlFor="practitioner-adeli">{t('practitioner.adeli')}</label>
              <input
                type="text"
                id="practitioner-adeli"
                name="adeli"
                value={formData.adeli || ''}
                onChange={handleChange}
                placeholder={t('practitioner.adeliPlaceholder')}
                className={FORM_CONTROL}
              />
            </div>
          </div>
        </div>

        {/* Signature Section */}
        <div className={FORM_SECTION}>
          <h3 className={FORM_SECTION_TITLE}>{t('practitioner.signature')}</h3>
          <div className={FORM_GROUP}>
            <label htmlFor="practitioner-signature">{t('practitioner.signatureImage')}</label>
            <div className={SIGNATURE_UPLOAD_CONTAINER}>
              <div className={SIGNATURE_INPUT_WRAPPER}>
                <input
                  type="file"
                  id="practitioner-signature"
                  name="signature"
                  accept="image/*"
                  onChange={handleSignatureChange}
                />
                <label htmlFor="practitioner-signature" className={SIGNATURE_UPLOAD_LABEL}>
                  {signaturePreview
                    ? `📝 ${t('practitioner.changeSignature')}`
                    : `📤 ${t('practitioner.chooseImage')}`}
                </label>
              </div>
              {signaturePreview && (
                <div className={SIGNATURE_PREVIEW}>
                  <img
                    src={signaturePreview}
                    alt={t('common.signaturePreview')}
                    className={SIGNATURE_PREVIEW_IMG}
                  />
                  <Button
                    type="button"
                    variant="secondary"
                    size="small"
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
                  </Button>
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

        <div className={FORM_ACTIONS}>
          <Button type="submit" variant="primary">
            💾 {t('practitioner.saveInfo')}
          </Button>
        </div>
      </form>
    </div>
  );
};

export default PractitionerView;
