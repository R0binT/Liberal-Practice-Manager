import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import Typography from '@mui/material/Typography';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Cropper, type ReactCropperElement } from 'react-cropper';
import { useTranslation } from 'react-i18next';
import 'cropperjs/dist/cropper.css';

import {
  getPractitioner,
  getPractitionerOriginalSignature,
  getPractitionerSignature,
  updatePractitioner,
} from '@/application-client/practitioner-client';
import { FeaturePageLayout } from '@/components/layout/FeaturePageLayout';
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

const AUTOSAVE_DEBOUNCE_MS = 700;
type SaveState = 'idle' | 'saving' | 'saved' | 'error';

const PractitionerView: React.FC = () => {
  const { t } = useTranslation();
  const { showError } = useNotificationContext();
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
  const [signatureOriginalSource, setSignatureOriginalSource] = useState<string>('');
  const [addressSuggestions, setAddressSuggestions] = useState<AddressSuggestion[]>([]);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [isLoadingAddress, setIsLoadingAddress] = useState(false);
  const [, setSaveState] = useState<SaveState>('idle');
  const [isCropDialogOpen, setIsCropDialogOpen] = useState(false);
  const [cropSourceImage, setCropSourceImage] = useState('');
  const addressInputRef = useRef<HTMLInputElement>(null);
  const signatureInputRef = useRef<HTMLInputElement>(null);
  const cropperRef = useRef<ReactCropperElement>(null);
  const suggestionsRef = useRef<HTMLDivElement>(null);
  const autosaveTimerRef = useRef<number | null>(null);
  const lastSavedSnapshotRef = useRef<string>('');
  const isSavingRef = useRef(false);
  const pendingSaveRef = useRef<{
    form: Partial<Practitioner>;
    signature: string;
    originalSignature?: string;
  } | null>(null);

  useEffect(() => {
    loadPractitionerData();
  }, []);

  useEffect(() => {
    return () => {
      if (autosaveTimerRef.current != null) {
        window.clearTimeout(autosaveTimerRef.current);
      }
    };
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

  const buildPractitionerPayload = useCallback(
    (source: Partial<Practitioner>): Partial<Practitioner> => {
      return {
        name: source.name || undefined,
        title: source.title || undefined,
        address: source.address || undefined,
        postalCode: source.postalCode || undefined,
        city: source.city || undefined,
        phone: source.phone || undefined,
        email: source.email || undefined,
        siret: source.siret || undefined,
        adeli: source.adeli || undefined,
      };
    },
    []
  );

  const buildSnapshot = useCallback((payload: Partial<Practitioner>, signature: string): string => {
    const normalizedSignature = signature.startsWith('data:') ? signature : '';
    return JSON.stringify({ payload, signature: normalizedSignature });
  }, []);

  const persistPractitioner = useCallback(
    async (
      nextForm: Partial<Practitioner>,
      nextSignature: string,
      originalSignature?: string
    ): Promise<void> => {
      const payload = buildPractitionerPayload(nextForm);
      const signatureData = nextSignature.startsWith('data:') ? nextSignature : '';
      const nextSnapshot = buildSnapshot(payload, signatureData);
      if (nextSnapshot === lastSavedSnapshotRef.current) {
        setSaveState('saved');
        return;
      }
      if (isSavingRef.current) {
        pendingSaveRef.current = {
          form: nextForm,
          signature: nextSignature,
          originalSignature,
        };
        return;
      }
      isSavingRef.current = true;
      setSaveState('saving');
      try {
        await updatePractitioner(payload, signatureData || undefined, originalSignature);
        lastSavedSnapshotRef.current = nextSnapshot;
        setSaveState('saved');
      } catch (error) {
        console.error('Error saving practitioner:', error);
        setSaveState('error');
        showError(t('practitioner.saveError'));
      } finally {
        isSavingRef.current = false;
        if (pendingSaveRef.current) {
          const pending = pendingSaveRef.current;
          pendingSaveRef.current = null;
          void persistPractitioner(pending.form, pending.signature, pending.originalSignature);
        }
      }
    },
    [buildPractitionerPayload, buildSnapshot, showError, t]
  );

  const scheduleAutosave = useCallback(
    (nextForm: Partial<Practitioner>, nextSignature: string): void => {
      if (autosaveTimerRef.current != null) {
        window.clearTimeout(autosaveTimerRef.current);
      }
      autosaveTimerRef.current = window.setTimeout(() => {
        void persistPractitioner(nextForm, nextSignature);
      }, AUTOSAVE_DEBOUNCE_MS);
    },
    [persistPractitioner]
  );

  const flushAutosave = useCallback((): void => {
    if (autosaveTimerRef.current != null) {
      window.clearTimeout(autosaveTimerRef.current);
      autosaveTimerRef.current = null;
    }
    void persistPractitioner(formData, signaturePreview);
  }, [formData, persistPractitioner, signaturePreview]);

  const loadPractitionerData = async () => {
    try {
      const practitioner = await getPractitioner();
      let loadedSignature = '';
      if (practitioner) {
        const nextForm: Partial<Practitioner> = {
          name: practitioner.name || '',
          title: practitioner.title || '',
          address: practitioner.address || '',
          postalCode: practitioner.postalCode || '',
          city: practitioner.city || '',
          phone: practitioner.phone || '',
          email: practitioner.email || '',
          siret: practitioner.siret || '',
          adeli: practitioner.adeli || '',
        };
        setFormData(nextForm);

        if (practitioner.signaturePath) {
          try {
            const signatureData = await getPractitionerSignature();
            if (signatureData) {
              loadedSignature = signatureData;
              setSignaturePreview(signatureData);
              const originalSignatureData =
                (await getPractitionerOriginalSignature()) ?? signatureData;
              setSignatureOriginalSource(originalSignatureData);
            }
          } catch (error) {
            console.error('Error loading signature:', error);
          }
        }
        lastSavedSnapshotRef.current = buildSnapshot(
          buildPractitionerPayload(nextForm),
          loadedSignature
        );
        setSaveState('saved');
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
    const nextForm = {
      ...formData,
      address: value,
    };
    setFormData(prev => ({
      ...prev,
      address: value,
    }));
    setSaveState('idle');
    scheduleAutosave(nextForm, signaturePreview);
    fetchAddressSuggestions(value);
  };

  const handleAddressSelect = (suggestion: AddressSuggestion) => {
    const nextForm = {
      ...formData,
      address: suggestion.value.address,
      postalCode: suggestion.value.postalCode,
      city: suggestion.value.city,
    };
    setFormData(prev => ({
      ...prev,
      address: suggestion.value.address,
      postalCode: suggestion.value.postalCode,
      city: suggestion.value.city,
    }));
    setShowSuggestions(false);
    setAddressSuggestions([]);
    setSaveState('idle');
    void persistPractitioner(nextForm, signaturePreview);
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    const nextForm = {
      ...formData,
      [name]: value || undefined,
    };
    setFormData(prev => ({
      ...prev,
      [name]: value || undefined,
    }));
    setSaveState('idle');
    scheduleAutosave(nextForm, signaturePreview);
  };

  const handleSignatureChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = event => {
        const result = event.target?.result as string;
        setSignatureOriginalSource(result);
        setSignaturePreview(result);
        setSaveState('idle');
        void persistPractitioner(formData, result, result);
        if (signatureInputRef.current) {
          signatureInputRef.current.value = '';
        }
      };
      reader.readAsDataURL(file);
    }
  };

  const handleOpenSignatureEditor = (): void => {
    if (!signatureOriginalSource) {
      signatureInputRef.current?.click();
      return;
    }
    setCropSourceImage(signatureOriginalSource);
    setIsCropDialogOpen(true);
  };

  const handleApplySignatureCrop = async (): Promise<void> => {
    if (!cropSourceImage || !cropperRef.current) {
      return;
    }
    try {
      const cropper = cropperRef.current.cropper;
      const canvas = cropper.getCroppedCanvas({
        fillColor: '#ffffff',
        imageSmoothingEnabled: true,
        imageSmoothingQuality: 'high',
      });
      const nextSignature = canvas?.toDataURL('image/png') ?? cropSourceImage;
      setSignaturePreview(nextSignature);
      setSaveState('idle');
      setIsCropDialogOpen(false);
      void persistPractitioner(formData, nextSignature);
      if (signatureInputRef.current) {
        signatureInputRef.current.value = '';
      }
    } catch (error) {
      console.error('Error processing signature image:', error);
      showError(t('practitioner.signatureProcessError'));
    }
  };

  return (
    <FeaturePageLayout>
      <Box
        component="section"
        sx={{
          ...layoutSx.formCard,
          width: '100%',
          maxWidth: '100%',
          p: 2,
          ...pageLayoutSx.contentSurface,
          ...pageLayoutSx.practitionerForm,
        }}
      >
        <Box
          sx={{
            display: 'grid',
            gridTemplateColumns: { xs: '1fr', xl: 'repeat(2, minmax(0, 1fr))' },
            gap: 2.5,
          }}
        >
          <Box sx={[pageLayoutSx.contentSurface, { p: 2.25, boxShadow: 'none' }]}>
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
                onBlur={flushAutosave}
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
                onBlur={flushAutosave}
                placeholder={t('practitioner.professionalTitlePlaceholder')}
                sx={layoutSx.formControl}
              />
            </Box>
          </Box>

          <Box sx={[pageLayoutSx.contentSurface, { p: 2.25, boxShadow: 'none' }]}>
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
                  onBlur={flushAutosave}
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
                  <Box
                    component="span"
                    sx={{
                      position: 'absolute',
                      right: '0.75rem',
                      top: '50%',
                      transform: 'translateY(-50%)',
                      color: 'text.secondary',
                    }}
                    aria-hidden
                  >
                    ⌛
                  </Box>
                )}
                {showSuggestions && addressSuggestions.length > 0 && (
                  <Box ref={suggestionsRef} sx={pageLayoutSx.addressSuggestions}>
                    {addressSuggestions.map((suggestion, index) => (
                      <Box
                        key={
                          suggestion.label ? `addr-${suggestion.label}-${index}` : `addr-${index}`
                        }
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
                  onBlur={flushAutosave}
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
                  onBlur={flushAutosave}
                  placeholder={t('practitioner.cityPlaceholder')}
                  sx={layoutSx.formControl}
                />
              </Box>
            </Box>
          </Box>

          <Box sx={[pageLayoutSx.contentSurface, { p: 2.25, boxShadow: 'none' }]}>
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
                  onBlur={flushAutosave}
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
                  onBlur={flushAutosave}
                  placeholder={t('practitioner.emailPlaceholder')}
                  sx={layoutSx.formControl}
                />
              </Box>
            </Box>
          </Box>

          <Box sx={[pageLayoutSx.contentSurface, { p: 2.25, boxShadow: 'none' }]}>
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
                  onBlur={flushAutosave}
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
                  onBlur={flushAutosave}
                  placeholder={t('practitioner.adeliPlaceholder')}
                  sx={layoutSx.formControl}
                />
              </Box>
            </Box>
          </Box>

          <Box
            sx={[
              pageLayoutSx.contentSurface,
              { p: 2.25, boxShadow: 'none', gridColumn: { xs: 'auto', xl: '1 / -1' } },
            ]}
          >
            <Typography component="h3" sx={pageLayoutSx.formSectionTitlePage}>
              {t('practitioner.signature')}
            </Typography>
            <Box sx={layoutSx.formGroup}>
              <label htmlFor="practitioner-signature">{t('practitioner.signatureImage')}</label>
              <Box
                sx={[
                  pageLayoutSx.signatureUploadContainer,
                  ...(signaturePreview
                    ? [
                        {
                          flexDirection: 'row' as const,
                          alignItems: 'center',
                          flexWrap: 'wrap' as const,
                          gap: 1.5,
                        },
                      ]
                    : []),
                ]}
              >
                <Box sx={pageLayoutSx.signatureInputWrapper}>
                  <input
                    ref={signatureInputRef}
                    type="file"
                    id="practitioner-signature"
                    name="signature"
                    accept="image/*"
                    onChange={handleSignatureChange}
                  />
                </Box>
                <Box
                  component="button"
                  type="button"
                  onClick={() => signatureInputRef.current?.click()}
                  sx={{
                    border: '1px dashed',
                    borderColor: 'divider',
                    borderRadius: 'var(--radius-md)',
                    p: 1.25,
                    width: 'fit-content',
                    minWidth: 220,
                    bgcolor: 'background.default',
                    cursor: 'pointer',
                    transition: 'border-color 0.2s, background-color 0.2s',
                    '&:hover': {
                      borderColor: 'primary.main',
                      bgcolor: 'action.hover',
                    },
                  }}
                >
                  {signaturePreview ? (
                    <Box sx={pageLayoutSx.signaturePreview}>
                      <Box
                        component="img"
                        src={signaturePreview}
                        alt={t('common.signaturePreview')}
                        sx={pageLayoutSx.signaturePreviewImg}
                      />
                    </Box>
                  ) : (
                    <Typography sx={pageLayoutSx.signatureUploadLabel}>
                      📤 {t('practitioner.chooseImage')}
                    </Typography>
                  )}
                </Box>
                {signaturePreview ? (
                  <Button
                    type="button"
                    size="small"
                    variant="outlined"
                    onClick={handleOpenSignatureEditor}
                  >
                    {t('practitioner.editSignature')}
                  </Button>
                ) : null}
              </Box>
              <Typography
                variant="caption"
                color="text.secondary"
                component="span"
                sx={{ display: 'block', mt: 1 }}
              >
                {t('practitioner.signatureFormats')}
              </Typography>
            </Box>
          </Box>
        </Box>
      </Box>
      <Dialog
        open={isCropDialogOpen}
        onClose={() => setIsCropDialogOpen(false)}
        fullWidth
        maxWidth="md"
      >
        <DialogTitle>{t('practitioner.editSignature')}</DialogTitle>
        <DialogContent>
          <Box
            sx={{
              position: 'relative',
              width: '100%',
              height: 360,
              bgcolor: 'background.default',
              borderRadius: 'var(--radius-md)',
              overflow: 'hidden',
            }}
          >
            {cropSourceImage ? (
              <Cropper
                ref={cropperRef}
                src={cropSourceImage}
                style={{ height: '100%', width: '100%' }}
                viewMode={1}
                dragMode="move"
                guides
                background={false}
                responsive
                autoCropArea={1}
                rotatable
                zoomable
                scalable={false}
                cropBoxMovable
                cropBoxResizable
                checkOrientation={false}
                wheelZoomRatio={0.08}
              />
            ) : null}
          </Box>
          <Box sx={{ mt: 2, display: 'flex', flexWrap: 'wrap', gap: 1 }}>
            <Button
              type="button"
              variant="outlined"
              size="small"
              onClick={() => cropperRef.current?.cropper.zoom(0.1)}
            >
              {t('practitioner.zoomIn')}
            </Button>
            <Button
              type="button"
              variant="outlined"
              size="small"
              onClick={() => cropperRef.current?.cropper.zoom(-0.1)}
            >
              {t('practitioner.zoomOut')}
            </Button>
            <Button
              type="button"
              variant="outlined"
              size="small"
              onClick={() => cropperRef.current?.cropper.rotate(-90)}
            >
              {t('practitioner.rotateLeft')}
            </Button>
            <Button
              type="button"
              variant="outlined"
              size="small"
              onClick={() => cropperRef.current?.cropper.rotate(90)}
            >
              {t('practitioner.rotateRight')}
            </Button>
            <Button
              type="button"
              variant="text"
              size="small"
              onClick={() => cropperRef.current?.cropper.reset()}
            >
              {t('common.reset')}
            </Button>
          </Box>
        </DialogContent>
        <DialogActions>
          <Button type="button" variant="outlined" onClick={() => setIsCropDialogOpen(false)}>
            {t('common.cancel')}
          </Button>
          <Button type="button" variant="contained" onClick={() => void handleApplySignatureCrop()}>
            {t('common.save')}
          </Button>
        </DialogActions>
      </Dialog>
    </FeaturePageLayout>
  );
};

export default PractitionerView;
