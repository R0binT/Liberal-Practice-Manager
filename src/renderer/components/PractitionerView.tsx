import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Typography from '@mui/material/Typography';
import React, { useState, useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';

import { layoutSx } from '@/lib/layout-sx';
import { pageLayoutSx } from '@/lib/page-layout-sx';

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
    <Box sx={layoutSx.viewShell}>
      <Box sx={layoutSx.viewHeader}>
        <div>
          <Typography component="h2" sx={layoutSx.viewHeaderTitle}>
            {t('practitioner.title')}
          </Typography>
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
      </Box>

      <Box
        component="form"
        sx={{
          ...layoutSx.formCard,
          width: '100%',
          maxWidth: '100%',
          ...pageLayoutSx.formPageBg,
          ...pageLayoutSx.practitionerForm,
        }}
        onSubmit={handleSubmit}
      >
        {/* Personal Information Section */}
        <Box sx={pageLayoutSx.formSectionPage}>
          <Typography component="h3" sx={pageLayoutSx.formSectionTitlePage}>
            {t('practitioner.personalInfo')}
          </Typography>
          <Box sx={layoutSx.formGroup}>
            <label htmlFor="practitioner-name">{t('practitioner.fullName')} *</label>
            <Box
              component="input"
              type="text"
              id="practitioner-name"
              name="name"
              value={formData.name || ''}
              onChange={handleChange}
              placeholder={t('practitioner.fullNamePlaceholder')}
              sx={layoutSx.formControl}
              required
            />
          </Box>
          <Box sx={layoutSx.formGroup}>
            <label htmlFor="practitioner-title">{t('practitioner.professionalTitle')}</label>
            <Box
              component="input"
              type="text"
              id="practitioner-title"
              name="title"
              value={formData.title || ''}
              onChange={handleChange}
              placeholder={t('practitioner.professionalTitlePlaceholder')}
              sx={layoutSx.formControl}
            />
          </Box>
        </Box>

        {/* Address Section */}
        <Box sx={pageLayoutSx.formSectionPage}>
          <Typography component="h3" sx={pageLayoutSx.formSectionTitlePage}>
            {t('practitioner.address')}
          </Typography>
          <Box sx={layoutSx.formGroup}>
            <label htmlFor="practitioner-address">{t('practitioner.address')}</label>
            <Box sx={{ position: 'relative' }}>
              <Box
                ref={addressInputRef}
                component="input"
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
                sx={{
                  ...layoutSx.formControl,
                  ...(isLoadingAddress ? { pr: '2.5rem' } : {}),
                }}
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
                <Box ref={suggestionsRef} sx={pageLayoutSx.addressSuggestions}>
                  {addressSuggestions.map((suggestion, index) => (
                    <Box
                      key={suggestion.label ? `addr-${suggestion.label}-${index}` : `addr-${index}`}
                      sx={pageLayoutSx.addressSuggestionItem}
                      onClick={() => handleAddressSelect(suggestion)}
                    >
                      <Box component="span" sx={pageLayoutSx.addressSuggestionIcon}>
                        📍
                      </Box>
                      <span>{suggestion.label}</span>
                    </Box>
                  ))}
                </Box>
              )}
            </Box>
          </Box>
          <Box sx={layoutSx.formRow}>
            <Box sx={layoutSx.formGroup}>
              <label htmlFor="practitioner-postal-code">{t('practitioner.postalCode')}</label>
              <Box
                component="input"
                type="text"
                id="practitioner-postal-code"
                name="postalCode"
                value={formData.postalCode || ''}
                onChange={handleChange}
                placeholder={t('practitioner.postalCodePlaceholder')}
                sx={layoutSx.formControl}
              />
            </Box>
            <Box sx={layoutSx.formGroup}>
              <label htmlFor="practitioner-city">{t('practitioner.city')}</label>
              <Box
                component="input"
                type="text"
                id="practitioner-city"
                name="city"
                value={formData.city || ''}
                onChange={handleChange}
                placeholder={t('practitioner.cityPlaceholder')}
                sx={layoutSx.formControl}
              />
            </Box>
          </Box>
        </Box>

        {/* Contact Information Section */}
        <Box sx={pageLayoutSx.formSectionPage}>
          <Typography component="h3" sx={pageLayoutSx.formSectionTitlePage}>
            {t('practitioner.contact')}
          </Typography>
          <Box sx={layoutSx.formRow}>
            <Box sx={layoutSx.formGroup}>
              <label htmlFor="practitioner-phone">{t('practitioner.phone')}</label>
              <Box
                component="input"
                type="tel"
                id="practitioner-phone"
                name="phone"
                value={formData.phone || ''}
                onChange={handleChange}
                placeholder={t('practitioner.phonePlaceholder')}
                sx={layoutSx.formControl}
              />
            </Box>
            <Box sx={layoutSx.formGroup}>
              <label htmlFor="practitioner-email">{t('practitioner.email')}</label>
              <Box
                component="input"
                type="email"
                id="practitioner-email"
                name="email"
                value={formData.email || ''}
                onChange={handleChange}
                placeholder={t('practitioner.emailPlaceholder')}
                sx={layoutSx.formControl}
              />
            </Box>
          </Box>
        </Box>

        {/* Professional Information Section */}
        <Box sx={pageLayoutSx.formSectionPage}>
          <Typography component="h3" sx={pageLayoutSx.formSectionTitlePage}>
            {t('practitioner.professionalInfo')}
          </Typography>
          <Box sx={layoutSx.formRow}>
            <Box sx={layoutSx.formGroup}>
              <label htmlFor="practitioner-siret">{t('practitioner.siret')}</label>
              <Box
                component="input"
                type="text"
                id="practitioner-siret"
                name="siret"
                value={formData.siret || ''}
                onChange={handleChange}
                placeholder={t('practitioner.siretPlaceholder')}
                sx={layoutSx.formControl}
              />
            </Box>
            <Box sx={layoutSx.formGroup}>
              <label htmlFor="practitioner-adeli">{t('practitioner.adeli')}</label>
              <Box
                component="input"
                type="text"
                id="practitioner-adeli"
                name="adeli"
                value={formData.adeli || ''}
                onChange={handleChange}
                placeholder={t('practitioner.adeliPlaceholder')}
                sx={layoutSx.formControl}
              />
            </Box>
          </Box>
        </Box>

        {/* Signature Section */}
        <Box sx={pageLayoutSx.formSectionPage}>
          <Typography component="h3" sx={pageLayoutSx.formSectionTitlePage}>
            {t('practitioner.signature')}
          </Typography>
          <Box sx={layoutSx.formGroup}>
            <label htmlFor="practitioner-signature">{t('practitioner.signatureImage')}</label>
            <Box sx={pageLayoutSx.signatureUploadContainer}>
              <Box sx={pageLayoutSx.signatureInputWrapper}>
                <input
                  type="file"
                  id="practitioner-signature"
                  name="signature"
                  accept="image/*"
                  onChange={handleSignatureChange}
                />
                <Typography
                  component="label"
                  htmlFor="practitioner-signature"
                  sx={pageLayoutSx.signatureUploadLabel}
                >
                  {signaturePreview
                    ? `📝 ${t('practitioner.changeSignature')}`
                    : `📤 ${t('practitioner.chooseImage')}`}
                </Typography>
              </Box>
              {signaturePreview && (
                <Box sx={pageLayoutSx.signaturePreview}>
                  <Box
                    component="img"
                    src={signaturePreview}
                    alt={t('common.signaturePreview')}
                    sx={pageLayoutSx.signaturePreviewImg}
                  />
                  <Button
                    type="button"
                    variant="outlined"
                    color="secondary"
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
                </Box>
              )}
            </Box>
            <small
              style={{
                color: 'var(--color-text-secondary)',
                display: 'block',
                marginTop: '0.5rem',
              }}
            >
              {t('practitioner.signatureFormats')}
            </small>
          </Box>
        </Box>

        <Box sx={layoutSx.formActions}>
          <Button type="submit" variant="contained" color="primary">
            💾 {t('practitioner.saveInfo')}
          </Button>
        </Box>
      </Box>
    </Box>
  );
};

export default PractitionerView;
