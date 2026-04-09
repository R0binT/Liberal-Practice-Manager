import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Typography from '@mui/material/Typography';
import React, { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';

import {
  COMMERCIAL_ACCESS_CHANGED_EVENT,
  readCommercialAccessSnapshot,
} from '@/lib/commercial-access';
import { layoutSx } from '@/lib/layout-sx';
import { pageLayoutSx } from '@/lib/page-layout-sx';

import type { Patient, BillingSession, Practitioner } from '../../shared/types';
import { CommercialFeatureKey, PaymentStatus } from '../../shared/types';
import type { ManualRecipientInfo, RecipientDisplayFields } from '../../shared/types/pdf';
import { DEFAULT_RECIPIENT_DISPLAY_FIELDS } from '../../shared/types/pdf';
import { useNotificationContext } from '../contexts/NotificationContext';
import { getResolvedEmailTemplate, splitFullName } from '../utils/emailTemplates';
import { parseRecipientTopInfoHtml } from '../utils/parseRecipientTopInfoHtml';

import EmailComposeModal from './EmailComposeModal';
import { EmptyState, SearchableSelect, RichTextEditor } from './shared';
import ProBadge from './shared/ProBadge';

interface QuotesViewProps {
  patients: Patient[];
  onRefreshPatients: () => void;
}

// Extended session type for quotes with quantity
interface QuoteSession extends BillingSession {
  quantity?: number;
}

const QuotesView: React.FC<QuotesViewProps> = ({
  patients,
  onRefreshPatients: _onRefreshPatients,
}) => {
  const { t, i18n } = useTranslation();
  const { showSuccess, showError } = useNotificationContext();
  const [recipientMode, setRecipientMode] = useState<'patient' | 'manual'>('patient');
  const [selectedPatientId, setSelectedPatientId] = useState<number | null>(null);
  const [patientSearchQuery, setPatientSearchQuery] = useState<string>('');
  const [manualRecipient, setManualRecipient] = useState<ManualRecipientInfo>({
    name: '',
    address: '',
    postalCode: '',
    city: '',
  });
  const [sessions, setSessions] = useState<QuoteSession[]>([]);
  const [practitioner, setPractitioner] = useState<Practitioner | undefined>(undefined);
  const [signaturePreview, setSignaturePreview] = useState<string>('');
  const [quoteValidityDays, setQuoteValidityDays] = useState<number>(30); // Default validity: 30 days
  const [paymentConditions, setPaymentConditions] = useState<string>('');
  const [recipientTopInfo, setRecipientTopInfo] = useState<string>('');
  const [recipientDisplayFields, setRecipientDisplayFields] = useState<RecipientDisplayFields>({
    ...DEFAULT_RECIPIENT_DISPLAY_FIELDS,
  });
  const [previewQuoteIdentifier, setPreviewQuoteIdentifier] = useState<string>('');

  // Email-after-save state
  const [sendByEmail, setSendByEmail] = useState(false);
  const [showEmailModal, setShowEmailModal] = useState(false);
  const [emailModalDefaults, setEmailModalDefaults] = useState<{
    to: string;
    subject: string;
    body: string;
    attachmentPath: string;
    attachmentName: string;
    patientId?: number;
  } | null>(null);
  const [commercialAccess, setCommercialAccess] = useState(() => readCommercialAccessSnapshot());
  const canAccessIntegrations = commercialAccess.entitledFeatures.includes(
    CommercialFeatureKey.ADVANCED_SYNC
  );

  useEffect(() => {
    const handleStorage = (): void => {
      setCommercialAccess(readCommercialAccessSnapshot());
    };
    window.addEventListener('storage', handleStorage);
    window.addEventListener(COMMERCIAL_ACCESS_CHANGED_EVENT, handleStorage);
    return () => {
      window.removeEventListener('storage', handleStorage);
      window.removeEventListener(COMMERCIAL_ACCESS_CHANGED_EVENT, handleStorage);
    };
  }, []);

  const loadPreviewQuoteIdentifier = async () => {
    try {
      const identifier = await window.electronAPI.quotes.getNextIdentifier();
      setPreviewQuoteIdentifier(identifier);
    } catch (error) {
      console.error('Error loading preview quote identifier:', error);
    }
  };

  const loadPractitioner = async () => {
    try {
      const loadedPractitioner = await window.electronAPI.practitioner.get();
      setPractitioner(loadedPractitioner);

      if (loadedPractitioner?.signaturePath) {
        try {
          const signatureData = await window.electronAPI.practitioner.getSignature();
          if (signatureData) {
            setSignaturePreview(signatureData);
          }
        } catch (error) {
          console.error('Error loading signature:', error);
        }
      } else {
        setSignaturePreview('');
      }
    } catch (error) {
      console.error('Error loading practitioner:', error);
    }
  };

  useEffect(() => {
    loadPractitioner();
    loadPreviewQuoteIdentifier();
  }, []);

  const handleAddSession = () => {
    const newSession: QuoteSession = {
      id: Date.now(), // Temporary ID
      patientId: selectedPatientId || 0, // Use 0 as placeholder for quotes without patient
      date: new Date().toISOString().split('T')[0],
      duration: 45, // Default duration: 45 minutes
      price: 60, // Default price: 60€
      quantity: 1,
      paymentStatus: PaymentStatus.UNPAID,
      createdAt: new Date().toISOString(),
    };
    setSessions([...sessions, newSession]);
  };

  const handleUpdateSession = (index: number, updates: Partial<QuoteSession>) => {
    const updated = [...sessions];
    updated[index] = { ...updated[index], ...updates };
    setSessions(updated);
  };

  const handleRemoveSession = (index: number) => {
    setSessions(sessions.filter((_, i) => i !== index));
  };

  const handleGeneratePDF = async () => {
    if (sessions.length === 0) {
      showError(t('quotes.noSessions'));
      return;
    }

    if (recipientMode === 'patient' && !selectedPatientId) {
      showError(t('quotes.noPatientSelected'));
      return;
    }

    // No validation needed for manual recipient - all fields are optional

    const psychologistInfo = practitioner
      ? {
          name: practitioner.name,
          title: practitioner.title,
          address: practitioner.address
            ? `${practitioner.address}${practitioner.postalCode && practitioner.city ? `, ${practitioner.postalCode} ${practitioner.city}` : ''}`.trim()
            : undefined,
          phone: practitioner.phone,
          email: practitioner.email,
          siret: practitioner.siret,
          adeli: practitioner.adeli,
        }
      : undefined;

    const totalAmount = sessions.reduce((sum, s) => sum + s.price * (s.quantity || 1), 0);
    const totalDuration = sessions.reduce((sum, s) => sum + s.duration * (s.quantity || 1), 0);

    // Convert QuoteSession to BillingSession for PDF generation, preserving quantity in a way PDF can access
    const sessionsForPDF = sessions.map(s => ({
      ...s,
      // Store quantity in notes temporarily if needed, or we'll access it directly
    }));

    // Ensure quote identifier is loaded before generating PDF
    let quoteIdentifier = previewQuoteIdentifier;
    if (!quoteIdentifier) {
      try {
        quoteIdentifier = await window.electronAPI.quotes.getNextIdentifier();
        setPreviewQuoteIdentifier(quoteIdentifier);
      } catch (error) {
        console.error('Error loading quote identifier:', error);
      }
    }

    const recipientTopInfoSegments = recipientTopInfo.trim()
      ? parseRecipientTopInfoHtml(recipientTopInfo)
      : undefined;

    const billingInfo = {
      patient:
        recipientMode === 'patient' && selectedPatientId
          ? patients.find(p => p.id === selectedPatientId)
          : undefined,
      manualRecipient: recipientMode === 'manual' ? manualRecipient : undefined,
      recipientTopInfoSegments: recipientTopInfoSegments?.length
        ? recipientTopInfoSegments
        : undefined,
      recipientDisplayFields:
        recipientMode === 'patient' && selectedPatientId ? recipientDisplayFields : undefined,
      sessions: sessionsForPDF,
      totalAmount,
      totalDuration,
      psychologistInfo,
      signaturePath: practitioner?.signaturePath,
      documentType: 'quote' as const,
      invoiceIdentifier: quoteIdentifier || undefined,
      quoteValidityDays,
      paymentConditions: paymentConditions || undefined,
      locale: i18n.language,
    };

    try {
      const result = await window.electronAPI.pdf.generate(billingInfo);

      if (!result) {
        showError(`${t('common.error')}: ${t('quotes.generateError')} - No result returned`);
        return;
      }

      if (result.success && result.path) {
        // Prepare quote data for history
        const quoteData = {
          patientId:
            recipientMode === 'patient' && selectedPatientId ? selectedPatientId : undefined,
          patientName:
            recipientMode === 'patient' && selectedPatient
              ? `${selectedPatient.firstName} ${selectedPatient.lastName}`
              : recipientMode === 'manual' && manualRecipient.name
                ? manualRecipient.name
                : undefined,
          manualRecipient: recipientMode === 'manual' ? manualRecipient : undefined,
          recipientDisplayFields:
            recipientMode === 'patient' && selectedPatientId ? recipientDisplayFields : undefined,
          sessions: sessionsForPDF,
          totalAmount,
          totalDuration,
          quoteValidityDays,
          paymentConditions: paymentConditions || undefined,
        };

        // Open save dialog to let user choose where to save the quote
        const saveResult = await window.electronAPI.pdf.save(
          result.path,
          undefined,
          undefined,
          quoteData
        );
        if (saveResult.success && !saveResult.cancelled && saveResult.path) {
          showSuccess(t('quotes.generateSuccess'), saveResult.path);
          // Reload so the next generated quote uses the correct identifier.
          await loadPreviewQuoteIdentifier();

          // Prompt to send quote by email (only if checkbox is checked)
          if (sendByEmail)
            try {
              const emailConfig = await window.electronAPI.email.getConfig();
              if (emailConfig?.connected) {
                const patient =
                  recipientMode === 'patient' && selectedPatientId
                    ? patients.find(p => p.id === selectedPatientId)
                    : undefined;
                const patientName = patient
                  ? `${patient.firstName} ${patient.lastName}`
                  : manualRecipient.name || '';
                const { firstName, lastName } = patient
                  ? { firstName: patient.firstName, lastName: patient.lastName }
                  : splitFullName(manualRecipient.name || '');
                const patientEmail = patient?.email || '';
                const pdfFileName = saveResult.path.split(/[\\/]/).pop() || 'devis.pdf';
                const vars = {
                  name: patientName,
                  firstName,
                  lastName,
                  identifier: quoteIdentifier || '',
                  amount: totalAmount.toFixed(2),
                };
                const resolved = await getResolvedEmailTemplate('quote', vars);
                const subject =
                  resolved?.subject ??
                  t('email.defaultQuoteSubject', { identifier: vars.identifier });
                const body = resolved?.body ?? t('email.defaultQuoteBody', vars);

                setEmailModalDefaults({
                  to: patientEmail,
                  subject,
                  body,
                  attachmentPath: saveResult.path,
                  attachmentName: pdfFileName,
                  patientId:
                    recipientMode === 'patient' ? (selectedPatientId ?? undefined) : undefined,
                });
                setShowEmailModal(true);
              }
            } catch (emailErr) {
              console.error('Error checking email config after save:', emailErr);
            }
        } else if (saveResult.cancelled) {
          // User cancelled, that's fine
        } else {
          showError(`${t('common.error')}: ${saveResult.error || t('quotes.saveError')}`);
        }
      } else {
        const errorMsg = result.error || t('quotes.generateError');
        showError(`${t('common.error')}: ${errorMsg}`);
      }
    } catch (error) {
      console.error('QuotesView: Exception during PDF generation:', error);
      const errorMsg = error instanceof Error ? error.message : t('quotes.generateError');
      showError(`${t('common.error')}: ${errorMsg}`);
    }
  };

  const filteredPatients = React.useMemo(() => {
    if (!patientSearchQuery.trim()) {
      return patients;
    }

    const query = patientSearchQuery.toLowerCase().trim();
    return patients.filter(patient => {
      const fullName = `${patient.firstName} ${patient.lastName}`.toLowerCase();
      const phone = patient.phone?.toLowerCase() || '';
      const email = patient.email?.toLowerCase() || '';
      const city = patient.city?.toLowerCase() || '';
      const address = patient.address?.toLowerCase() || '';

      return (
        fullName.includes(query) ||
        phone.includes(query) ||
        email.includes(query) ||
        city.includes(query) ||
        address.includes(query)
      );
    });
  }, [patients, patientSearchQuery]);

  const selectedPatient = patients.find(p => p.id === selectedPatientId);
  const totalAmount = sessions.reduce((sum, s) => sum + s.price, 0);
  const totalDuration = sessions.reduce((sum, s) => sum + s.duration, 0);
  const sortedSessions = [...sessions].sort(
    (a, b) => new Date(a.date).getTime() - new Date(b.date).getTime()
  );

  return (
    <Box sx={layoutSx.viewShell}>
      <Box sx={layoutSx.viewHeader}>
        <Typography component="h2" sx={layoutSx.viewHeaderTitle}>
          {t('quotes.title')}
        </Typography>
      </Box>
      <Box sx={pageLayoutSx.billingContainer}>
        <Box sx={pageLayoutSx.billingSelectionSidebar}>
          <h3>{t('quotes.recipient')}</h3>
          <Box component="form" sx={layoutSx.formCard}>
            <Box sx={layoutSx.formGroup}>
              <label>{t('quotes.recipientMode')}</label>
              <div style={{ display: 'flex', gap: '1rem', marginTop: '0.5rem' }}>
                <label
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.5rem',
                    cursor: 'pointer',
                  }}
                >
                  <input
                    type="radio"
                    name="recipientMode"
                    value="patient"
                    checked={recipientMode === 'patient'}
                    onChange={_e => {
                      setRecipientMode('patient');
                      setManualRecipient({ name: '', address: '', postalCode: '', city: '' });
                    }}
                  />
                  {t('quotes.fromPatient')}
                </label>
                <label
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.5rem',
                    cursor: 'pointer',
                  }}
                >
                  <input
                    type="radio"
                    name="recipientMode"
                    value="manual"
                    checked={recipientMode === 'manual'}
                    onChange={_e => {
                      setRecipientMode('manual');
                      setSelectedPatientId(null);
                      setRecipientDisplayFields({ ...DEFAULT_RECIPIENT_DISPLAY_FIELDS });
                    }}
                  />
                  {t('quotes.manualEntry')}
                </label>
              </div>
            </Box>

            {recipientMode === 'patient' ? (
              <>
                <SearchableSelect
                  id="quote-patient"
                  label={t('common.patient')}
                  placeholder={t('quotes.selectPatient')}
                  searchPlaceholder={t('patients.searchPlaceholder')}
                  value={selectedPatientId}
                  options={filteredPatients.map(p => ({
                    value: p.id!,
                    label: `${p.firstName} ${p.lastName}`,
                  }))}
                  onSelect={value =>
                    setSelectedPatientId(
                      value ? (typeof value === 'number' ? value : parseInt(String(value))) : null
                    )
                  }
                  onSearch={query => setPatientSearchQuery(query)}
                  required
                  emptyMessage={t('patients.noPatients')}
                />
                {selectedPatientId && (
                  <Box sx={layoutSx.formGroup}>
                    <label>{t('quotes.displayFieldsLabel')}</label>
                    <div
                      style={{
                        display: 'flex',
                        flexWrap: 'wrap',
                        gap: '0.75rem 1.5rem',
                        marginTop: '0.25rem',
                      }}
                    >
                      {(
                        [
                          ['name', 'quotes.displayName'],
                          ['address', 'quotes.displayAddress'],
                          ['postalCodeCity', 'quotes.displayPostalCodeCity'],
                          ['phone', 'quotes.displayPhone'],
                          ['email', 'quotes.displayEmail'],
                          ['socialSecurityNumber', 'quotes.displaySocialSecurityNumber'],
                          ['dateOfBirth', 'quotes.displayDateOfBirth'],
                        ] as [keyof RecipientDisplayFields, string][]
                      ).map(([field, labelKey]) => (
                        <label
                          key={field}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: '0.35rem',
                            cursor: 'pointer',
                          }}
                        >
                          <input
                            type="checkbox"
                            checked={recipientDisplayFields[field] ?? false}
                            onChange={e =>
                              setRecipientDisplayFields(prev => ({
                                ...prev,
                                [field]: e.target.checked,
                              }))
                            }
                          />
                          {t(labelKey)}
                        </label>
                      ))}
                    </div>
                  </Box>
                )}
              </>
            ) : (
              <>
                <Box sx={layoutSx.formGroup}>
                  <label htmlFor="manual-name">{t('quotes.recipientName')}</label>
                  <textarea
                    id="manual-name"
                    rows={3}
                    value={manualRecipient.name || ''}
                    onChange={e => setManualRecipient({ ...manualRecipient, name: e.target.value })}
                    placeholder={t('quotes.recipientNamePlaceholder')}
                  />
                </Box>
                <Box sx={layoutSx.formGroup}>
                  <label htmlFor="manual-address">{t('patients.address')}</label>
                  <input
                    type="text"
                    id="manual-address"
                    value={manualRecipient.address || ''}
                    onChange={e =>
                      setManualRecipient({ ...manualRecipient, address: e.target.value })
                    }
                    placeholder={t('patients.address')}
                  />
                </Box>
                <Box sx={layoutSx.formRow}>
                  <Box sx={layoutSx.formGroup}>
                    <label htmlFor="manual-postalCode">{t('patients.postalCode')}</label>
                    <input
                      type="text"
                      id="manual-postalCode"
                      value={manualRecipient.postalCode}
                      onChange={e =>
                        setManualRecipient({ ...manualRecipient, postalCode: e.target.value })
                      }
                      placeholder={t('patients.postalCode')}
                    />
                  </Box>
                  <Box sx={layoutSx.formGroup}>
                    <label htmlFor="manual-city">{t('patients.city')}</label>
                    <input
                      type="text"
                      id="manual-city"
                      value={manualRecipient.city}
                      onChange={e =>
                        setManualRecipient({ ...manualRecipient, city: e.target.value })
                      }
                      placeholder={t('patients.city')}
                    />
                  </Box>
                </Box>
              </>
            )}

            <RichTextEditor
              id="quote-recipient-top-info"
              label={t('billing.recipientTopInfo')}
              placeholder={t('billing.recipientTopInfoPlaceholder')}
              value={recipientTopInfo}
              onChange={setRecipientTopInfo}
              rows={3}
            />

            <div style={{ marginTop: '2rem' }}>
              <h3>{t('quotes.quoteInfo')}</h3>
              <Box sx={layoutSx.formGroup}>
                <label htmlFor="quote-validity">{t('quotes.validityDays')} *</label>
                <input
                  type="number"
                  id="quote-validity"
                  value={quoteValidityDays}
                  onChange={e => setQuoteValidityDays(parseInt(e.target.value) || 30)}
                  min="1"
                  required
                />
                <small
                  style={{
                    color: 'var(--color-text-secondary)',
                    display: 'block',
                    marginTop: '0.25rem',
                  }}
                >
                  {t('quotes.validityDaysHint')}
                </small>
              </Box>
              <Box sx={layoutSx.formGroup}>
                <label htmlFor="quote-payment">{t('quotes.paymentConditions')}</label>
                <textarea
                  id="quote-payment"
                  value={paymentConditions}
                  onChange={e => setPaymentConditions(e.target.value)}
                  placeholder={t('quotes.paymentConditionsPlaceholder')}
                  rows={3}
                />
              </Box>
            </div>

            <div style={{ marginTop: '2rem' }}>
              <h3>{t('quotes.sessions')}</h3>
              <Button
                type="button"
                variant="contained"
                color="primary"
                sx={{ mb: 2, width: '100%' }}
                onClick={handleAddSession}
              >
                {t('quotes.addSession')}
              </Button>

              {sessions.length === 0 ? (
                <EmptyState variant="inline" description={t('quotes.noSessions')} />
              ) : (
                <>
                  {sessions.map((session, index) => (
                    <Box key={session.id} sx={{ ...pageLayoutSx.appointmentCheckboxItem, mb: 2 }}>
                      <Box sx={layoutSx.formRow}>
                        <Box sx={layoutSx.formGroup}>
                          <label>{t('quotes.quantity')}</label>
                          <input
                            type="number"
                            value={session.quantity || 1}
                            onChange={e =>
                              handleUpdateSession(index, {
                                quantity: parseInt(e.target.value) || 1,
                              })
                            }
                            min="1"
                          />
                        </Box>
                        <Box sx={layoutSx.formGroup}>
                          <label>
                            {t('common.duration')} ({t('invoices.min')})
                          </label>
                          <input
                            type="number"
                            value={session.duration}
                            onChange={e =>
                              handleUpdateSession(index, {
                                duration: parseInt(e.target.value) || 0,
                              })
                            }
                            min="0"
                          />
                        </Box>
                      </Box>
                      <Box sx={layoutSx.formRow}>
                        <Box sx={layoutSx.formGroup}>
                          <label>{t('common.price')} (€)</label>
                          <input
                            type="number"
                            step="0.01"
                            value={session.price}
                            onChange={e =>
                              handleUpdateSession(index, { price: parseFloat(e.target.value) || 0 })
                            }
                            min="0"
                          />
                        </Box>
                        <Box sx={layoutSx.formGroup}>
                          <label>{t('quotes.total')} (€)</label>
                          <input
                            type="number"
                            step="0.01"
                            value={((session.quantity || 1) * session.price).toFixed(2)}
                            disabled
                            style={{ backgroundColor: '#f5f5f5' }}
                          />
                        </Box>
                      </Box>
                      <Button
                        type="button"
                        variant="outlined"
                        color="secondary"
                        size="small"
                        onClick={() => handleRemoveSession(index)}
                      >
                        {t('common.delete')}
                      </Button>
                    </Box>
                  ))}
                  <Box sx={pageLayoutSx.sessionTotal}>
                    <strong>
                      {t('quotes.totalLines')}: {sessions.length}
                    </strong>
                    <br />
                    {t('quotes.totalSessions')}:{' '}
                    {sessions.reduce((sum, s) => sum + (s.quantity || 1), 0)}
                    <br />
                    {t('billing.totalDuration')}: {totalDuration} {t('invoices.min')}
                    <br />
                    {t('billing.totalAmount')}: {totalAmount.toFixed(2)} €
                  </Box>
                </>
              )}
            </div>
          </Box>
        </Box>

        <Box sx={pageLayoutSx.billingGenerateSection}>
          <h3>{t('quotes.generateQuote')}</h3>
          <Box sx={pageLayoutSx.invoicePreview}>
            {sessions.length === 0 ? (
              <EmptyState variant="inline" description={t('quotes.addSessionsFirst')} />
            ) : (
              <Box sx={pageLayoutSx.invoicePreviewContent}>
                {/* Quote number at top center */}
                <Box sx={pageLayoutSx.invoicePreviewHeader}>
                  <Typography component="h2" sx={pageLayoutSx.invoicePreviewNumber}>
                    {previewQuoteIdentifier ? previewQuoteIdentifier.toUpperCase() : 'DEVIS'}
                  </Typography>
                </Box>

                {/* Two-column layout: EMETTEUR (left) and DESTINATAIRE (right) */}
                <Box sx={pageLayoutSx.invoicePreviewTwoColumns}>
                  {/* Left column: EMETTEUR */}
                  <Box sx={pageLayoutSx.invoicePreviewEmitter}>
                    <Box sx={pageLayoutSx.invoicePreviewSectionTitle}>{t('billing.emitter')}</Box>
                    {practitioner && (
                      <>
                        {practitioner.name && (
                          <Box sx={pageLayoutSx.invoicePreviewEmitterName}>{practitioner.name}</Box>
                        )}
                        {practitioner.title && (
                          <Box sx={pageLayoutSx.invoicePreviewEmitterText}>
                            {practitioner.title}
                          </Box>
                        )}
                        {practitioner.address && (
                          <Box sx={pageLayoutSx.invoicePreviewEmitterText}>
                            {practitioner.address}
                          </Box>
                        )}
                        {practitioner.postalCode && practitioner.city && (
                          <Box sx={pageLayoutSx.invoicePreviewEmitterText}>
                            {practitioner.postalCode} {practitioner.city}
                          </Box>
                        )}
                        {practitioner.phone && (
                          <Box sx={pageLayoutSx.invoicePreviewEmitterText}>
                            {practitioner.phone}
                          </Box>
                        )}
                        {practitioner.email && (
                          <Box sx={pageLayoutSx.invoicePreviewEmitterEmail}>
                            {practitioner.email}
                          </Box>
                        )}
                      </>
                    )}

                    {/* Date below emitter info */}
                    <Box sx={pageLayoutSx.invoicePreviewDate}>
                      <Box component="span" sx={pageLayoutSx.invoicePreviewDateLabel}>
                        {t('invoices.date')} :{' '}
                      </Box>
                      <Box component="span" sx={pageLayoutSx.invoicePreviewDateValue}>
                        {new Date().toLocaleDateString('fr-FR', {
                          day: 'numeric',
                          month: 'long',
                          year: 'numeric',
                        })}
                      </Box>
                    </Box>
                  </Box>

                  {/* Right column: DESTINATAIRE */}
                  <Box sx={pageLayoutSx.invoicePreviewRecipient}>
                    <Box sx={pageLayoutSx.invoicePreviewSectionTitle}>{t('billing.recipient')}</Box>
                    {recipientTopInfo.trim() && (
                      <Box
                        sx={pageLayoutSx.invoicePreviewRecipientTopInfo}
                        dangerouslySetInnerHTML={{ __html: recipientTopInfo }}
                      />
                    )}
                    {recipientMode === 'patient' && selectedPatient ? (
                      <>
                        <Box sx={pageLayoutSx.invoicePreviewRecipientName}>
                          {selectedPatient.firstName} {selectedPatient.lastName}
                        </Box>
                        {selectedPatient.address && (
                          <Box sx={pageLayoutSx.invoicePreviewRecipientText}>
                            {selectedPatient.address}
                          </Box>
                        )}
                        {selectedPatient.postalCode && selectedPatient.city && (
                          <Box sx={pageLayoutSx.invoicePreviewRecipientText}>
                            {selectedPatient.postalCode} {selectedPatient.city}
                          </Box>
                        )}
                      </>
                    ) : (
                      <>
                        {manualRecipient.name && (
                          <Box sx={pageLayoutSx.invoicePreviewRecipientName}>
                            {manualRecipient.name}
                          </Box>
                        )}
                        {manualRecipient.address && (
                          <Box sx={pageLayoutSx.invoicePreviewRecipientText}>
                            {manualRecipient.address}
                          </Box>
                        )}
                        {manualRecipient.postalCode && manualRecipient.city && (
                          <Box sx={pageLayoutSx.invoicePreviewRecipientText}>
                            {manualRecipient.postalCode} {manualRecipient.city}
                          </Box>
                        )}
                      </>
                    )}
                  </Box>
                </Box>

                {/* Table: DESCRIPTION, Prix unitaire, Montant HT */}
                <Box sx={pageLayoutSx.invoicePreviewTableContainer}>
                  <Box sx={pageLayoutSx.invoicePreviewTableHeader}>
                    <Box sx={pageLayoutSx.invoicePreviewColDesc}>{t('billing.description')}</Box>
                    <Box sx={pageLayoutSx.invoicePreviewColPrice}>{t('billing.unitPrice')}</Box>
                    <Box sx={pageLayoutSx.invoicePreviewColAmount}>{t('billing.amountHT')}</Box>
                  </Box>
                  <Box sx={pageLayoutSx.invoicePreviewTableBody}>
                    {sortedSessions.map((session, index) => {
                      const quantity = session.quantity || 1;
                      const unitPrice = session.price;
                      const totalPrice = unitPrice * quantity;
                      const durationText = session.duration
                        ? ` (${session.duration} ${t('invoices.min')})`
                        : '';
                      return (
                        <Box key={session.id || index} sx={pageLayoutSx.invoicePreviewTableRow}>
                          <Box sx={pageLayoutSx.invoicePreviewColDesc}>
                            {t('billing.consultation')}
                            {durationText} {quantity > 1 ? `(x${quantity})` : ''}
                          </Box>
                          <Box sx={pageLayoutSx.invoicePreviewColPrice}>{unitPrice.toFixed(2)}</Box>
                          <Box sx={pageLayoutSx.invoicePreviewColAmount}>
                            {totalPrice.toFixed(2)}
                          </Box>
                        </Box>
                      );
                    })}
                  </Box>
                </Box>

                {/* Total HT - right aligned */}
                <Box sx={pageLayoutSx.invoicePreviewTotal}>
                  <Box component="span" sx={pageLayoutSx.invoicePreviewTotalLabel}>
                    {t('billing.totalHT')} :{' '}
                  </Box>
                  <Box component="span" sx={pageLayoutSx.invoicePreviewTotalValue}>
                    {totalAmount.toFixed(2).replace('.', ',')} euros
                  </Box>
                </Box>

                {/* TVA note - right aligned */}
                <Box sx={pageLayoutSx.invoicePreviewTva}>{t('billing.vatNote')}</Box>

                {/* Signature at bottom right */}
                {signaturePreview && (
                  <Box sx={pageLayoutSx.invoicePreviewSignature}>
                    <img src={signaturePreview} alt={t('common.signature')} />
                  </Box>
                )}

                {/* SIRET and ADELI at bottom center */}
                {(practitioner?.siret || practitioner?.adeli) && (
                  <Box sx={pageLayoutSx.invoicePreviewFooter}>
                    {practitioner.siret && (
                      <Box sx={pageLayoutSx.invoicePreviewFooterItem}>
                        <strong>SIRET :</strong> {practitioner.siret}
                      </Box>
                    )}
                    {practitioner.adeli && (
                      <Box sx={pageLayoutSx.invoicePreviewFooterItem}>
                        <strong>ADELI :</strong> {practitioner.adeli}
                      </Box>
                    )}
                  </Box>
                )}
              </Box>
            )}
          </Box>
          <div
            style={{ marginTop: '1.5rem', paddingTop: '1.5rem', borderTop: '1px solid #e0e0e0' }}
          >
            {!canAccessIntegrations && (
              <Box sx={{ mb: 1 }}>
                <ProBadge size="default" sx={{ mb: 0.75 }} />
                <Typography component="p" sx={layoutSx.settingsDescription}>
                  {t('commercialAccess.lockedDescription')}
                </Typography>
              </Box>
            )}
            <label
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '0.5rem',
                marginBottom: '1rem',
                cursor: canAccessIntegrations ? 'pointer' : 'not-allowed',
                fontSize: '0.9rem',
                opacity: canAccessIntegrations ? 1 : 0.65,
              }}
            >
              <input
                type="checkbox"
                checked={sendByEmail}
                onChange={e => setSendByEmail(e.target.checked)}
                disabled={!canAccessIntegrations}
              />
              {t('email.sendAfterSave')}
              {!canAccessIntegrations ? <ProBadge size="compact" sx={{ ml: 0.5 }} /> : null}
            </label>
            <Button
              type="button"
              variant="contained"
              color="success"
              sx={{ width: '100%' }}
              onClick={handleGeneratePDF}
            >
              {t('quotes.generatePDF')}
            </Button>
          </div>
        </Box>
      </Box>

      {emailModalDefaults && (
        <EmailComposeModal
          isOpen={showEmailModal}
          onClose={() => {
            setShowEmailModal(false);
            setEmailModalDefaults(null);
          }}
          defaultTo={emailModalDefaults.to}
          defaultSubject={emailModalDefaults.subject}
          defaultBody={emailModalDefaults.body}
          attachmentPath={emailModalDefaults.attachmentPath}
          attachmentName={emailModalDefaults.attachmentName}
          patientId={emailModalDefaults.patientId}
        />
      )}
    </Box>
  );
};

export default QuotesView;
