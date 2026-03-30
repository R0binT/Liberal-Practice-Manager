import React, { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';

import {
  APPOINTMENT_CHECKBOX_CHECKBOX,
  APPOINTMENT_CHECKBOX_CONTENT,
  APPOINTMENT_CHECKBOX_ITEM,
  APPOINTMENT_CHECKBOX_ITEM_BILLED,
  APPOINTMENT_CHECKBOX_ITEM_SELECTED,
  APPOINTMENT_INVOICE_INFO,
  APPOINTMENT_META,
  APPOINTMENT_PRICE,
  BILLED_BADGE,
  BILLING_CONTAINER,
  BILLING_GENERATE_SECTION,
  BILLING_SELECTION_SIDEBAR,
  FORM_GROUP,
  FORM_ROW,
  INVOICE_BADGE,
  INVOICE_PREVIEW,
  INVOICE_PREVIEW_COL_AMOUNT,
  INVOICE_PREVIEW_COL_DATE,
  INVOICE_PREVIEW_COL_DESC,
  INVOICE_PREVIEW_COL_PRICE,
  INVOICE_PREVIEW_CONTENT,
  INVOICE_PREVIEW_DATE,
  INVOICE_PREVIEW_DATE_LABEL,
  INVOICE_PREVIEW_DATE_VALUE,
  INVOICE_PREVIEW_EMITTER,
  INVOICE_PREVIEW_EMITTER_EMAIL,
  INVOICE_PREVIEW_EMITTER_NAME,
  INVOICE_PREVIEW_EMITTER_TEXT,
  INVOICE_PREVIEW_FOOTER,
  INVOICE_PREVIEW_FOOTER_ITEM,
  INVOICE_PREVIEW_HEADER,
  INVOICE_PREVIEW_NUMBER,
  INVOICE_PREVIEW_PAYMENT_CONDITIONS,
  INVOICE_PREVIEW_PAYMENT_CONDITIONS_TEXT,
  INVOICE_PREVIEW_PAYMENT_CONDITIONS_TITLE,
  INVOICE_PREVIEW_RECIPIENT,
  INVOICE_PREVIEW_RECIPIENT_NAME,
  INVOICE_PREVIEW_RECIPIENT_TEXT,
  INVOICE_PREVIEW_RECIPIENT_TOP_INFO,
  INVOICE_PREVIEW_SECTION_TITLE,
  INVOICE_PREVIEW_SIGNATURE,
  INVOICE_PREVIEW_TABLE_BODY,
  INVOICE_PREVIEW_TABLE_CONTAINER,
  INVOICE_PREVIEW_TABLE_HEADER,
  INVOICE_PREVIEW_TABLE_ROW,
  INVOICE_PREVIEW_TOTAL,
  INVOICE_PREVIEW_TOTAL_LABEL,
  INVOICE_PREVIEW_TOTAL_VALUE,
  INVOICE_PREVIEW_TVA,
  INVOICE_PREVIEW_TWO_COLUMNS,
  PAYMENT_STATUS_BADGE,
  PAYMENT_STATUS_BADGE_PAID,
  SESSION_TOTAL,
  SESSIONS_PREVIEW,
  FORM_CARD,
  VIEW_HEADER,
  VIEW_HEADER_TITLE,
  VIEW_SHELL,
} from '@/lib/layout-classes';
import { cn } from '@/lib/utils';

import type { Patient, BillingSession, Practitioner } from '../../shared/types';
import { PaymentMethod, PaymentStatus } from '../../shared/types';
import type { ManualRecipientInfo, RecipientDisplayFields } from '../../shared/types/pdf';
import { DEFAULT_RECIPIENT_DISPLAY_FIELDS } from '../../shared/types/pdf';
import { useNotificationContext } from '../contexts/NotificationContext';
import { getResolvedEmailTemplate, splitFullName } from '../utils/emailTemplates';
import { parseRecipientTopInfoHtml } from '../utils/parseRecipientTopInfoHtml';

import ContextMenu from './ContextMenu';
import CreateAppointmentModal from './CreateAppointmentModal';
import EditAppointmentModal from './EditAppointmentModal';
import EmailComposeModal from './EmailComposeModal';
import { Button, DatePicker, EmptyState, RichTextEditor, SearchableSelect } from './shared';

interface BillingViewProps {
  patients: Patient[];
  onRefreshPatients: () => void;
}

interface AppointmentInvoiceInfo {
  invoiceId: number;
  invoiceDate: string;
}

// Generate invoice number in format YY-MM (e.g., 25-01 for January 2025)
function _generateInvoiceNumber(invoiceDate?: string): string {
  const date = invoiceDate ? new Date(invoiceDate) : new Date();
  const year = date.getFullYear().toString().slice(-2); // Last 2 digits of year
  const month = (date.getMonth() + 1).toString().padStart(2, '0'); // Month with leading zero
  return `${year}-${month}`;
}

type TranslateFn = (key: string, opts?: Record<string, unknown>) => string;

// Generate payment conditions text from sessions
// Returns an array of payment strings, one per payment method (merged)
function generatePaymentConditions(
  t: TranslateFn,
  sessions: BillingSession[],
  locale: string
): string[] {
  const paidSessions = sessions.filter(
    s => s.paymentStatus === PaymentStatus.PAID && s.paidAt && s.paymentMethod
  );

  if (paidSessions.length === 0) {
    return [];
  }

  // Group by payment method only - use translated labels
  const paymentMethodLabels: Record<PaymentMethod, string> = {
    [PaymentMethod.CASH]: t('invoices.paymentMethods.cash'),
    [PaymentMethod.CREDIT_CARD]: t('invoices.paymentMethods.credit_card'),
    [PaymentMethod.CHECK]: t('invoices.paymentMethods.check'),
    [PaymentMethod.BANK_TRANSFER]: t('invoices.paymentMethods.bank_transfer'),
    [PaymentMethod.OTHER]: t('invoices.paymentMethods.other'),
  };

  // Group sessions by payment method only
  const paymentGroups = new Map<PaymentMethod, Date[]>();

  paidSessions.forEach(session => {
    if (session.paidAt && session.paymentMethod) {
      const paymentDate = new Date(session.paidAt);

      if (!paymentGroups.has(session.paymentMethod)) {
        paymentGroups.set(session.paymentMethod, []);
      }

      // Add date if not already present (to avoid duplicates)
      const dates = paymentGroups.get(session.paymentMethod)!;
      const dateKey = paymentDate.toISOString().split('T')[0]; // YYYY-MM-DD
      if (!dates.some(d => d.toISOString().split('T')[0] === dateKey)) {
        dates.push(paymentDate);
      }
    }
  });

  const dateLocale = locale.startsWith('fr') ? 'fr-FR' : 'en-GB';
  const datesAnd = t('billing.datesAnd');

  // Convert groups to payment strings, sorted by earliest date for each method
  const paymentStrings: string[] = [];

  Array.from(paymentGroups.entries())
    .sort(([_methodA, datesA], [_methodB, datesB]) => {
      // Sort by earliest date in each group
      const earliestA = Math.min(...datesA.map(d => d.getTime()));
      const earliestB = Math.min(...datesB.map(d => d.getTime()));
      return earliestA - earliestB;
    })
    .forEach(([method, dates]) => {
      // Sort dates within the group
      dates.sort((a, b) => a.getTime() - b.getTime());

      const methodText = paymentMethodLabels[method];

      // Format dates with locale
      const formattedDates = dates.map(date => {
        return date.toLocaleDateString(dateLocale, {
          day: 'numeric',
          month: 'long',
          year: 'numeric',
        });
      });

      // Create payment string with all dates
      const datesText =
        formattedDates.length === 1
          ? formattedDates[0]
          : formattedDates.slice(0, -1).join(', ') +
            datesAnd +
            formattedDates[formattedDates.length - 1];
      paymentStrings.push(t('billing.paymentByMethodOn', { method: methodText, date: datesText }));
    });

  return paymentStrings;
}

const BillingView: React.FC<BillingViewProps> = ({ patients, onRefreshPatients }) => {
  const { t, i18n } = useTranslation();
  const { showSuccess, showError } = useNotificationContext();
  const [selectedPatientId, setSelectedPatientId] = useState<number | null>(null);
  const [patientSearchQuery, setPatientSearchQuery] = useState<string>('');
  const [periodStart, setPeriodStart] = useState<string>('');
  const [periodEnd, setPeriodEnd] = useState<string>('');
  const [allAppointments, setAllAppointments] = useState<BillingSession[]>([]);
  const [selectedSessions, setSelectedSessions] = useState<BillingSession[]>([]);
  const [practitioner, setPractitioner] = useState<Practitioner | undefined>(undefined);
  const [signaturePreview, setSignaturePreview] = useState<string>('');
  const [appointmentInvoices, setAppointmentInvoices] = useState<
    Map<number, AppointmentInvoiceInfo[]>
  >(new Map());
  const [contextMenu, setContextMenu] = useState<{
    x: number;
    y: number;
    appointmentId: number;
  } | null>(null);
  const [editingAppointment, setEditingAppointment] = useState<BillingSession | null>(null);
  const [showCreateModal, setShowCreateModal] = useState<boolean>(false);
  const [previewInvoiceIdentifier, setPreviewInvoiceIdentifier] = useState<string>('');
  const [recipientMode, setRecipientMode] = useState<'patient' | 'manual'>('patient');
  const [manualRecipient, setManualRecipient] = useState<ManualRecipientInfo>({
    name: '',
    address: '',
    postalCode: '',
    city: '',
  });
  const [recipientTopInfo, setRecipientTopInfo] = useState<string>('');
  const [recipientDisplayFields, setRecipientDisplayFields] = useState<RecipientDisplayFields>({
    ...DEFAULT_RECIPIENT_DISPLAY_FIELDS,
  });
  const [createdPatientId, setCreatedPatientId] = useState<number | null>(null);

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

  const loadPractitioner = async () => {
    try {
      const loadedPractitioner = await window.electronAPI.practitioner.get();
      setPractitioner(loadedPractitioner);

      // Load signature if available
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

  const loadPreviewInvoiceIdentifier = async () => {
    try {
      const identifier = await window.electronAPI.invoices.getNextIdentifier();
      console.log('BillingView - Loaded preview invoice identifier:', identifier);
      setPreviewInvoiceIdentifier(identifier);
    } catch (error) {
      console.error('Error loading preview invoice identifier:', error);
    }
  };

  const loadSessionsForPatient = async (patientId: number) => {
    try {
      const appointments = await window.electronAPI.billing.getByPatient(patientId);
      setAllAppointments(appointments);
      setSelectedSessions([]);
    } catch (error) {
      console.error('Error loading sessions:', error);
      showError(t('appointments.loadError'));
    }
  };

  const loadInvoicesForPatient = async (patientId: number) => {
    try {
      const allInvoices = await window.electronAPI.invoices.getAll();
      const patientInvoices = allInvoices.filter(inv => inv.patientId === patientId);

      // Create a map of appointment ID to invoices that contain it
      const appointmentToInvoices = new Map<number, AppointmentInvoiceInfo[]>();

      patientInvoices.forEach(invoice => {
        invoice.sessions.forEach(session => {
          if (session.id) {
            const existing = appointmentToInvoices.get(session.id) || [];
            existing.push({
              invoiceId: invoice.id!,
              invoiceDate: invoice.createdAt,
            });
            appointmentToInvoices.set(session.id, existing);
          }
        });
      });

      setAppointmentInvoices(appointmentToInvoices);
    } catch (error) {
      console.error('Error loading invoices:', error);
    }
  };

  useEffect(() => {
    /* eslint-disable react-hooks/set-state-in-effect -- intentional: load data on mount */
    loadPractitioner();
    loadPreviewInvoiceIdentifier();
    /* eslint-enable react-hooks/set-state-in-effect */
  }, []);

  useEffect(() => {
    const patientIdToUse = recipientMode === 'patient' ? selectedPatientId : createdPatientId;
    if (patientIdToUse) {
      /* eslint-disable react-hooks/set-state-in-effect -- intentional: load when patient/filters change */
      loadSessionsForPatient(patientIdToUse);
      loadInvoicesForPatient(patientIdToUse);
      /* eslint-enable react-hooks/set-state-in-effect */
    } else {
      setAllAppointments([]);
      setSelectedSessions([]);
      setAppointmentInvoices(new Map());
    }
  }, [selectedPatientId, createdPatientId, periodStart, periodEnd, recipientMode]);

  const toggleAppointment = (appointmentId: number) => {
    const appointment = allAppointments.find(a => a.id === appointmentId);
    if (!appointment) return;

    const index = selectedSessions.findIndex(s => s.id === appointmentId);
    if (index >= 0) {
      setSelectedSessions(selectedSessions.filter(s => s.id !== appointmentId));
    } else {
      setSelectedSessions([...selectedSessions, appointment]);
    }
  };

  const handleContextMenu = (e: React.MouseEvent, appointmentId: number) => {
    e.preventDefault();
    e.stopPropagation();
    setContextMenu({
      x: e.clientX,
      y: e.clientY,
      appointmentId,
    });
  };

  const handleEditAppointment = (appointmentId: number) => {
    const appointment = allAppointments.find(a => a.id === appointmentId);
    if (appointment) {
      setEditingAppointment(appointment);
    }
    setContextMenu(null);
  };

  const handleAppointmentUpdated = async (updatedAppointment: BillingSession) => {
    // Update the appointment in the local state
    setAllAppointments(prev =>
      prev.map(apt => (apt.id === updatedAppointment.id ? updatedAppointment : apt))
    );

    // Update selected sessions if this appointment was selected
    setSelectedSessions(prev =>
      prev.map(s => (s.id === updatedAppointment.id ? updatedAppointment : s))
    );

    // Reload appointments to ensure consistency
    if (selectedPatientId) {
      await loadSessionsForPatient(selectedPatientId);
    }
  };

  const handleCreateAppointment = async (
    appointmentData: Omit<BillingSession, 'id' | 'createdAt'>
  ) => {
    try {
      // Use the selected patient ID or created patient ID
      const patientIdToUse = selectedPatientId || createdPatientId;

      if (!patientIdToUse) {
        showError(t('billing.noPatientSelected'));
        return;
      }

      // Create appointment with the patient ID
      await window.electronAPI.billing.create({
        ...appointmentData,
        patientId: patientIdToUse,
      });

      setShowCreateModal(false);
      showSuccess(t('appointments.createSuccess'));

      // Reload appointments to show the new one
      await loadSessionsForPatient(patientIdToUse);
    } catch (error) {
      console.error('Error creating appointment:', error);
      showError(t('appointments.createError'));
    }
  };

  const toggleSelectAll = (checked: boolean) => {
    const filtered = getFilteredAppointments();
    if (checked) {
      const newSelected = [...selectedSessions];
      filtered.forEach(apt => {
        if (!newSelected.some(s => s.id === apt.id)) {
          newSelected.push(apt);
        }
      });
      setSelectedSessions(newSelected);
    } else {
      setSelectedSessions(selectedSessions.filter(s => !filtered.some(a => a.id === s.id)));
    }
  };

  const getFilteredAppointments = (): BillingSession[] => {
    let filtered = allAppointments;
    // Exclude cancelled appointments from invoice generation
    filtered = filtered.filter(a => !a.cancelled);
    if (periodStart) {
      filtered = filtered.filter(a => a.date >= periodStart);
    }
    if (periodEnd) {
      filtered = filtered.filter(a => a.date <= periodEnd);
    }
    return filtered;
  };

  const handleGeneratePDF = async () => {
    if (recipientMode === 'patient' && !selectedPatientId) {
      showError(t('billing.noPatientSelected'));
      return;
    }
    if (selectedSessions.length === 0) {
      showError(t('billing.noAppointmentsSelected'));
      return;
    }

    let patient =
      recipientMode === 'patient' && selectedPatientId
        ? patients.find(p => p.id === selectedPatientId)
        : undefined;

    // If manual mode and we have manual recipient info, create or get patient
    if (recipientMode === 'manual' && manualRecipient.name) {
      try {
        // Check if we already created a patient for this manual recipient
        if (createdPatientId) {
          patient = patients.find(p => p.id === createdPatientId);
          if (!patient) {
            // Patient was created but not in current list, fetch it
            patient = await window.electronAPI.patients.getById(createdPatientId);
          }
        } else {
          // Create a new patient from manual recipient info
          // Parse name: if it contains a space, split it; otherwise use as lastName
          const nameParts = manualRecipient.name.trim().split(/\s+/);
          const firstName = nameParts.length > 1 ? nameParts[0] : '';
          const lastName =
            nameParts.length > 1 ? nameParts.slice(1).join(' ') : manualRecipient.name;

          const newPatient = await window.electronAPI.patients.create({
            firstName: firstName || 'N/A',
            lastName: lastName,
            address: manualRecipient.address,
            postalCode: manualRecipient.postalCode,
            city: manualRecipient.city,
          });

          setCreatedPatientId(newPatient.id!);
          patient = newPatient;

          // Refresh patients list and switch to patient mode
          await onRefreshPatients();
          setRecipientMode('patient');
          setSelectedPatientId(newPatient.id!);

          showSuccess(t('patients.createSuccess'));
        }
      } catch (error) {
        console.error('Error creating patient from manual recipient:', error);
        showError(t('patients.saveError'));
        return;
      }
    }

    if (recipientMode === 'patient' && !patient) {
      showError(t('patients.noPatients'));
      return;
    }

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

    // Ensure invoice identifier is loaded before generating PDF
    let invoiceIdentifier = previewInvoiceIdentifier;
    if (!invoiceIdentifier) {
      try {
        invoiceIdentifier = await window.electronAPI.invoices.getNextIdentifier();
        setPreviewInvoiceIdentifier(invoiceIdentifier);
        console.log(
          'BillingView - Loaded invoice identifier just before PDF generation:',
          invoiceIdentifier
        );
      } catch (error) {
        console.error('Error loading invoice identifier:', error);
      }
    }

    const totalAmount = selectedSessions.reduce((sum, s) => sum + s.price, 0);
    const totalDuration = selectedSessions.reduce((sum, s) => sum + s.duration, 0);

    // Use the created patient if available, otherwise use manual recipient
    const finalPatientForPDF =
      patient || (createdPatientId ? patients.find(p => p.id === createdPatientId) : undefined);

    const recipientTopInfoSegments = recipientTopInfo.trim()
      ? parseRecipientTopInfoHtml(recipientTopInfo)
      : undefined;

    const billingInfo = {
      patient: finalPatientForPDF || (recipientMode === 'patient' ? patient : undefined),
      manualRecipient:
        recipientMode === 'manual' && !finalPatientForPDF ? manualRecipient : undefined,
      recipientTopInfoSegments: recipientTopInfoSegments?.length
        ? recipientTopInfoSegments
        : undefined,
      recipientDisplayFields:
        recipientMode === 'patient' && finalPatientForPDF ? recipientDisplayFields : undefined,
      sessions: selectedSessions,
      totalAmount,
      totalDuration,
      periodStart: periodStart || undefined,
      periodEnd: periodEnd || undefined,
      psychologistInfo,
      signaturePath: practitioner?.signaturePath,
      invoiceIdentifier: invoiceIdentifier || undefined,
      locale: i18n.language,
    };

    console.log('BillingView - Generating PDF with invoiceIdentifier:', invoiceIdentifier);
    console.log('BillingView - Full billingInfo:', billingInfo);

    try {
      console.log('BillingView: Starting PDF generation...');
      const result = await window.electronAPI.pdf.generate(billingInfo);
      console.log('BillingView: PDF generation result:', JSON.stringify(result, null, 2));
      console.log('BillingView: Result type:', typeof result);
      console.log('BillingView: Result success:', result?.success);
      console.log('BillingView: Result path:', result?.path);
      console.log('BillingView: Result error:', result?.error);

      if (!result) {
        console.error('BillingView: No result returned from PDF generation');
        showError(`${t('common.error')}: ${t('billing.generateError')} - No result returned`);
        return;
      }

      if (result.success && result.path) {
        console.log('BillingView: PDF generated successfully, proceeding to save dialog...');
        // Check if all selected sessions are paid
        const allSessionsPaid = selectedSessions.every(s => s.paymentStatus === PaymentStatus.PAID);
        // If all sessions are paid and have the same payment method, use it
        let paymentMethod: PaymentMethod | undefined = undefined;
        if (allSessionsPaid) {
          const paymentMethods = selectedSessions
            .map(s => s.paymentMethod)
            .filter((m): m is PaymentMethod => m !== undefined);
          if (paymentMethods.length > 0 && new Set(paymentMethods).size === 1) {
            paymentMethod = paymentMethods[0];
          }
        }
        // Use the created patient if we're in manual mode and created one
        const finalPatient =
          patient || (createdPatientId ? patients.find(p => p.id === createdPatientId) : undefined);

        const invoiceData = {
          patientId: finalPatient ? finalPatient.id : undefined,
          patientName: finalPatient
            ? `${finalPatient.firstName} ${finalPatient.lastName}`
            : recipientMode === 'manual' && manualRecipient.name
              ? manualRecipient.name
              : undefined,
          manualRecipient:
            recipientMode === 'manual' && !finalPatient ? manualRecipient : undefined,
          recipientTopInfoSegments: recipientTopInfoSegments?.length
            ? recipientTopInfoSegments
            : undefined,
          recipientDisplayFields:
            recipientMode === 'patient' && finalPatient ? recipientDisplayFields : undefined,
          sessions: selectedSessions,
          totalAmount,
          totalDuration,
          periodStart: periodStart || undefined,
          periodEnd: periodEnd || undefined,
          paymentStatus: allSessionsPaid ? PaymentStatus.PAID : PaymentStatus.UNPAID,
          paymentMethod: paymentMethod,
          paidAt: allSessionsPaid ? new Date().toISOString() : undefined,
        };

        const saveResult = await window.electronAPI.pdf.save(result.path, invoiceData);
        if (saveResult.success && !saveResult.cancelled && saveResult.path) {
          showSuccess(t('billing.generateSuccess'), saveResult.path);
          onRefreshPatients();
          // Reload invoice info to update the billed appointments display
          const patientIdToReload =
            recipientMode === 'patient' ? selectedPatientId : createdPatientId;
          if (patientIdToReload) {
            loadInvoicesForPatient(patientIdToReload);
          }
          // Reload preview invoice identifier for next invoice
          loadPreviewInvoiceIdentifier();

          // Prompt to send invoice by email (only if checkbox is checked)
          if (sendByEmail)
            try {
              const emailConfig = await window.electronAPI.email.getConfig();
              if (emailConfig?.connected) {
                const patientName = finalPatient
                  ? `${finalPatient.firstName} ${finalPatient.lastName}`
                  : manualRecipient.name || '';
                const { firstName, lastName } = finalPatient
                  ? { firstName: finalPatient.firstName, lastName: finalPatient.lastName }
                  : splitFullName(manualRecipient.name || '');
                const patientEmail = finalPatient?.email || '';
                const pdfFileName = saveResult.path.split(/[\\/]/).pop() || 'facture.pdf';
                const vars = {
                  name: patientName,
                  firstName,
                  lastName,
                  identifier: invoiceIdentifier || '',
                  amount: totalAmount.toFixed(2),
                };
                const resolved = await getResolvedEmailTemplate('invoice', vars);
                const subject =
                  resolved?.subject ??
                  t('email.defaultInvoiceSubject', { identifier: vars.identifier });
                const body = resolved?.body ?? t('email.defaultInvoiceBody', vars);

                setEmailModalDefaults({
                  to: patientEmail,
                  subject,
                  body,
                  attachmentPath: saveResult.path,
                  attachmentName: pdfFileName,
                  patientId:
                    recipientMode === 'patient'
                      ? (selectedPatientId ?? createdPatientId ?? undefined)
                      : undefined,
                });
                setShowEmailModal(true);
              }
            } catch (emailErr) {
              // Email config check failed silently – don't block the save success
              console.error('Error checking email config after save:', emailErr);
            }
        } else if (saveResult.cancelled) {
          // User cancelled, that's fine
        } else {
          showError(`${t('common.error')}: ${saveResult.error || t('invoices.resaveError')}`);
        }
      } else {
        const errorMsg = result.error || t('billing.generateError');
        console.error('BillingView: PDF generation failed:', errorMsg);
        showError(`${t('common.error')}: ${errorMsg}`);
      }
    } catch (error) {
      console.error('BillingView: Exception during PDF generation:', error);
      const errorMsg = error instanceof Error ? error.message : t('billing.generateError');
      showError(`${t('common.error')}: ${errorMsg}`);
    }
  };

  // Filter patients based on search query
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

  const filteredAppointments = getFilteredAppointments();
  const selectedPatient = patients.find(p => p.id === selectedPatientId);
  const totalAmount = selectedSessions.reduce((sum, s) => sum + s.price, 0);
  const _totalDuration = selectedSessions.reduce((sum, s) => sum + s.duration, 0);
  const sortedSessions = [...selectedSessions].sort(
    (a, b) => new Date(a.date).getTime() - new Date(b.date).getTime()
  );
  const paymentConditions = generatePaymentConditions(t, sortedSessions, i18n.language);

  return (
    <div className={VIEW_SHELL}>
      <div className={VIEW_HEADER}>
        <h2 className={VIEW_HEADER_TITLE}>{t('billing.title')}</h2>
      </div>
      <div className={BILLING_CONTAINER}>
        <div className={BILLING_SELECTION_SIDEBAR}>
          <h3>{t('billing.recipient')}</h3>
          <form className={FORM_CARD}>
            <div className={FORM_GROUP}>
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
                      setCreatedPatientId(null);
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
                      setCreatedPatientId(null);
                      setRecipientDisplayFields({ ...DEFAULT_RECIPIENT_DISPLAY_FIELDS });
                    }}
                  />
                  {t('quotes.manualEntry')}
                </label>
              </div>
            </div>

            {recipientMode === 'patient' ? (
              <>
                <SearchableSelect
                  id="generate-patient"
                  label={t('common.patient')}
                  placeholder={t('billing.selectPatient')}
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
                  <div className={FORM_GROUP}>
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
                  </div>
                )}
              </>
            ) : (
              <>
                <div className={FORM_GROUP}>
                  <label htmlFor="manual-name">{t('quotes.recipientName')}</label>
                  <textarea
                    id="manual-name"
                    rows={3}
                    value={manualRecipient.name || ''}
                    onChange={e => setManualRecipient({ ...manualRecipient, name: e.target.value })}
                    placeholder={t('quotes.recipientNamePlaceholder')}
                  />
                </div>
                <div className={FORM_GROUP}>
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
                </div>
                <div className={FORM_ROW}>
                  <div className={FORM_GROUP}>
                    <label htmlFor="manual-postalCode">{t('patients.postalCode')}</label>
                    <input
                      type="text"
                      id="manual-postalCode"
                      value={manualRecipient.postalCode || ''}
                      onChange={e =>
                        setManualRecipient({ ...manualRecipient, postalCode: e.target.value })
                      }
                      placeholder={t('patients.postalCode')}
                    />
                  </div>
                  <div className={FORM_GROUP}>
                    <label htmlFor="manual-city">{t('patients.city')}</label>
                    <input
                      type="text"
                      id="manual-city"
                      value={manualRecipient.city || ''}
                      onChange={e =>
                        setManualRecipient({ ...manualRecipient, city: e.target.value })
                      }
                      placeholder={t('patients.city')}
                    />
                  </div>
                </div>
              </>
            )}
            <RichTextEditor
              id="recipient-top-info"
              label={t('billing.recipientTopInfo')}
              placeholder={t('billing.recipientTopInfoPlaceholder')}
              value={recipientTopInfo}
              onChange={setRecipientTopInfo}
              rows={3}
            />
            <div className={FORM_ROW}>
              <DatePicker
                id="period-start"
                name="period-start"
                label={t('billing.periodStart')}
                value={periodStart}
                onChange={e => setPeriodStart(e.target.value)}
              />
              <DatePicker
                id="period-end"
                name="period-end"
                label={t('billing.periodEnd')}
                value={periodEnd}
                onChange={e => setPeriodEnd(e.target.value)}
              />
            </div>
            <div className={SESSIONS_PREVIEW}>
              {recipientMode === 'patient' && !selectedPatientId ? (
                <EmptyState variant="inline" description={t('billing.selectPatient')} />
              ) : (
                <>
                  {(recipientMode === 'patient' ||
                    (recipientMode === 'manual' && manualRecipient.name)) && (
                    <div style={{ marginBottom: '1rem' }}>
                      <Button
                        type="button"
                        variant="primary"
                        className="mb-4 w-full"
                        onClick={async () => {
                          // If in manual mode, create patient first if not already created
                          if (
                            recipientMode === 'manual' &&
                            manualRecipient.name &&
                            !createdPatientId
                          ) {
                            try {
                              const nameParts = manualRecipient.name.trim().split(/\s+/);
                              const firstName = nameParts.length > 1 ? nameParts[0] : '';
                              const lastName =
                                nameParts.length > 1
                                  ? nameParts.slice(1).join(' ')
                                  : manualRecipient.name;

                              const newPatient = await window.electronAPI.patients.create({
                                firstName: firstName || 'N/A',
                                lastName: lastName,
                                address: manualRecipient.address,
                                postalCode: manualRecipient.postalCode,
                                city: manualRecipient.city,
                              });

                              setCreatedPatientId(newPatient.id!);

                              // Refresh patients list and switch to patient mode
                              await onRefreshPatients();
                              setRecipientMode('patient');
                              setSelectedPatientId(newPatient.id!);

                              showSuccess(t('patients.createSuccess'));
                            } catch (error) {
                              console.error('Error creating patient from manual recipient:', error);
                              showError(t('patients.saveError'));
                              return; // Don't open modal if patient creation failed
                            }
                          }
                          setShowCreateModal(true);
                        }}
                      >
                        {t('appointments.newAppointment')}
                      </Button>
                    </div>
                  )}
                  {filteredAppointments.length === 0 ? (
                    <EmptyState
                      variant="inline"
                      description={t('appointments.noAppointmentsFiltered')}
                    />
                  ) : (
                    <>
                      <div style={{ marginBottom: '1rem' }}>
                        <label
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: '0.5rem',
                            cursor: 'pointer',
                          }}
                        >
                          <input
                            type="checkbox"
                            checked={
                              filteredAppointments.length > 0 &&
                              filteredAppointments.every(a =>
                                selectedSessions.some(s => s.id === a.id)
                              )
                            }
                            onChange={e => toggleSelectAll(e.target.checked)}
                            style={{ width: '18px', height: '18px' }}
                          />
                          <strong>
                            {t('billing.selectAll')} ({filteredAppointments.length}{' '}
                            {t('billing.appointments')})
                          </strong>
                        </label>
                      </div>
                      {filteredAppointments.map(appointment => {
                        const isSelected = selectedSessions.some(s => s.id === appointment.id);
                        const date = new Date(appointment.date);
                        const formattedDate = date.toLocaleDateString('fr-FR', {
                          weekday: 'short',
                          year: 'numeric',
                          month: 'short',
                          day: 'numeric',
                        });
                        const invoiceInfo = appointment.id
                          ? appointmentInvoices.get(appointment.id)
                          : undefined;
                        const isBilled = invoiceInfo && invoiceInfo.length > 0;

                        return (
                          <div
                            key={appointment.id}
                            className={cn(
                              APPOINTMENT_CHECKBOX_ITEM,
                              isSelected && APPOINTMENT_CHECKBOX_ITEM_SELECTED,
                              isBilled && APPOINTMENT_CHECKBOX_ITEM_BILLED
                            )}
                            onClick={() => appointment.id && toggleAppointment(appointment.id)}
                            onContextMenu={e =>
                              appointment.id && handleContextMenu(e, appointment.id)
                            }
                          >
                            <input
                              type="checkbox"
                              checked={isSelected}
                              onChange={() => appointment.id && toggleAppointment(appointment.id)}
                              onClick={e => e.stopPropagation()}
                              className={APPOINTMENT_CHECKBOX_CHECKBOX}
                            />
                            <div className={APPOINTMENT_CHECKBOX_CONTENT}>
                              <div
                                style={{
                                  display: 'flex',
                                  alignItems: 'center',
                                  gap: '0.5rem',
                                  flexWrap: 'wrap',
                                }}
                              >
                                <strong>{formattedDate}</strong>
                                {appointment.cancelled && (
                                  <span className="inline-block rounded-xl bg-[#dc3545] px-3 py-1 text-[0.8rem] font-semibold text-white">
                                    {t('appointments.cancelled')}
                                  </span>
                                )}
                                {!appointment.cancelled &&
                                  appointment.paymentStatus === PaymentStatus.PAID && (
                                    <span
                                      className={cn(
                                        PAYMENT_STATUS_BADGE,
                                        PAYMENT_STATUS_BADGE_PAID
                                      )}
                                    >
                                      {t('invoices.paid')}
                                    </span>
                                  )}
                                {isBilled && (
                                  <span
                                    className={BILLED_BADGE}
                                    title={t('invoices.billedIn', { count: invoiceInfo!.length })}
                                  >
                                    ✓ {t('invoices.billed')}
                                  </span>
                                )}
                              </div>
                              <div className={APPOINTMENT_META}>
                                <span>
                                  {t('common.duration')}: {appointment.duration} {t('invoices.min')}
                                </span>
                                {appointment.notes && <span>• {appointment.notes}</span>}
                              </div>
                              {isBilled && invoiceInfo && (
                                <div className={APPOINTMENT_INVOICE_INFO}>
                                  {invoiceInfo.map((info, idx) => {
                                    const invoiceDate = new Date(info.invoiceDate);
                                    return (
                                      <span key={idx} className={INVOICE_BADGE}>
                                        {t('invoices.invoice')} #{info.invoiceId} (
                                        {invoiceDate.toLocaleDateString('fr-FR', {
                                          day: '2-digit',
                                          month: '2-digit',
                                          year: 'numeric',
                                        })}
                                        )
                                      </span>
                                    );
                                  })}
                                </div>
                              )}
                            </div>
                            <div className={APPOINTMENT_PRICE}>
                              {appointment.price.toFixed(2)} €
                            </div>
                          </div>
                        );
                      })}
                      <div className={SESSION_TOTAL}>
                        <strong>
                          {t('billing.total')}: {selectedSessions.length}{' '}
                          {t('billing.appointments')}
                        </strong>
                        <br />
                        {t('billing.totalDuration')}:{' '}
                        {selectedSessions.reduce((sum, s) => sum + s.duration, 0)}{' '}
                        {t('invoices.min')}
                        <br />
                        {t('billing.totalAmount')}:{' '}
                        {selectedSessions.reduce((sum, s) => sum + s.price, 0).toFixed(2)} €
                      </div>
                    </>
                  )}
                </>
              )}
            </div>
          </form>
        </div>

        <div className={BILLING_GENERATE_SECTION}>
          <h3>{t('billing.generateInvoice')}</h3>
          <div className={INVOICE_PREVIEW}>
            {(recipientMode === 'patient' && !selectedPatientId) ||
            selectedSessions.length === 0 ? (
              <EmptyState
                variant="inline"
                description={
                  recipientMode === 'patient'
                    ? t('billing.selectPatient')
                    : t('billing.noAppointmentsSelected')
                }
              />
            ) : (
              <div className={INVOICE_PREVIEW_CONTENT}>
                {/* Invoice number at top center */}
                <div className={INVOICE_PREVIEW_HEADER}>
                  <h2 className={INVOICE_PREVIEW_NUMBER}>
                    {previewInvoiceIdentifier
                      ? previewInvoiceIdentifier.toUpperCase()
                      : t('billing.invoice')}
                  </h2>
                </div>

                {/* Two-column layout: EMETTEUR (left) and DESTINATAIRE (right) */}
                <div className={INVOICE_PREVIEW_TWO_COLUMNS}>
                  {/* Left column: EMETTEUR */}
                  <div className={INVOICE_PREVIEW_EMITTER}>
                    <div className={INVOICE_PREVIEW_SECTION_TITLE}>{t('billing.emitter')}</div>
                    {practitioner && (
                      <>
                        {practitioner.name && (
                          <div className={INVOICE_PREVIEW_EMITTER_NAME}>{practitioner.name}</div>
                        )}
                        {practitioner.title && (
                          <div className={INVOICE_PREVIEW_EMITTER_TEXT}>{practitioner.title}</div>
                        )}
                        {practitioner.address && (
                          <div className={INVOICE_PREVIEW_EMITTER_TEXT}>{practitioner.address}</div>
                        )}
                        {practitioner.postalCode && practitioner.city && (
                          <div className={INVOICE_PREVIEW_EMITTER_TEXT}>
                            {practitioner.postalCode} {practitioner.city}
                          </div>
                        )}
                        {practitioner.phone && (
                          <div className={INVOICE_PREVIEW_EMITTER_TEXT}>{practitioner.phone}</div>
                        )}
                        {practitioner.email && (
                          <div className={INVOICE_PREVIEW_EMITTER_EMAIL}>{practitioner.email}</div>
                        )}
                      </>
                    )}

                    {/* Date below emitter info */}
                    <div className={INVOICE_PREVIEW_DATE}>
                      <span className={INVOICE_PREVIEW_DATE_LABEL}>{t('invoices.date')} : </span>
                      <span className={INVOICE_PREVIEW_DATE_VALUE}>
                        {new Date().toLocaleDateString('fr-FR', {
                          day: 'numeric',
                          month: 'long',
                          year: 'numeric',
                        })}
                      </span>
                    </div>
                  </div>

                  {/* Right column: DESTINATAIRE */}
                  <div className={INVOICE_PREVIEW_RECIPIENT}>
                    <div className={INVOICE_PREVIEW_SECTION_TITLE}>{t('billing.recipient')}</div>
                    {recipientTopInfo.trim() && (
                      <div
                        className={INVOICE_PREVIEW_RECIPIENT_TOP_INFO}
                        dangerouslySetInnerHTML={{ __html: recipientTopInfo }}
                      />
                    )}
                    {recipientMode === 'patient' && selectedPatient ? (
                      <>
                        <div className={INVOICE_PREVIEW_RECIPIENT_NAME}>
                          {selectedPatient.firstName} {selectedPatient.lastName}
                        </div>
                        {selectedPatient.address && (
                          <div className={INVOICE_PREVIEW_RECIPIENT_TEXT}>
                            {selectedPatient.address}
                          </div>
                        )}
                        {selectedPatient.postalCode && selectedPatient.city && (
                          <div className={INVOICE_PREVIEW_RECIPIENT_TEXT}>
                            {selectedPatient.postalCode} {selectedPatient.city}
                          </div>
                        )}
                      </>
                    ) : (
                      <>
                        {manualRecipient.name && (
                          <div className={INVOICE_PREVIEW_RECIPIENT_NAME}>
                            {manualRecipient.name}
                          </div>
                        )}
                        {manualRecipient.address && (
                          <div className={INVOICE_PREVIEW_RECIPIENT_TEXT}>
                            {manualRecipient.address}
                          </div>
                        )}
                        {manualRecipient.postalCode && manualRecipient.city && (
                          <div className={INVOICE_PREVIEW_RECIPIENT_TEXT}>
                            {manualRecipient.postalCode} {manualRecipient.city}
                          </div>
                        )}
                      </>
                    )}
                  </div>
                </div>

                {/* Table: DESCRIPTION, DATE, Prix unitaire, Montant HT */}
                <div className={INVOICE_PREVIEW_TABLE_CONTAINER}>
                  <div className={INVOICE_PREVIEW_TABLE_HEADER}>
                    <div className={INVOICE_PREVIEW_COL_DESC}>{t('billing.description')}</div>
                    <div className={INVOICE_PREVIEW_COL_DATE}>{t('invoices.date')}</div>
                    <div className={INVOICE_PREVIEW_COL_PRICE}>{t('billing.unitPrice')}</div>
                    <div className={INVOICE_PREVIEW_COL_AMOUNT}>{t('billing.amountHT')}</div>
                  </div>
                  <div className={INVOICE_PREVIEW_TABLE_BODY}>
                    {sortedSessions.map(session => {
                      const date = new Date(session.date);
                      const dateText = date.toLocaleDateString('fr-FR', {
                        day: '2-digit',
                        month: '2-digit',
                        year: '2-digit',
                      });
                      return (
                        <div key={session.id} className={INVOICE_PREVIEW_TABLE_ROW}>
                          <div className={INVOICE_PREVIEW_COL_DESC}>
                            {t('billing.consultation')}
                          </div>
                          <div className={INVOICE_PREVIEW_COL_DATE}>{dateText}</div>
                          <div className={INVOICE_PREVIEW_COL_PRICE}>
                            {session.price.toFixed(2)}
                          </div>
                          <div className={INVOICE_PREVIEW_COL_AMOUNT}>
                            {session.price.toFixed(2)}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Total HT - right aligned */}
                <div className={INVOICE_PREVIEW_TOTAL}>
                  <span className={INVOICE_PREVIEW_TOTAL_LABEL}>{t('billing.totalHT')} : </span>
                  <span className={INVOICE_PREVIEW_TOTAL_VALUE}>
                    {totalAmount.toFixed(2).replace('.', ',')} euros
                  </span>
                </div>

                {/* TVA note - right aligned */}
                <div className={INVOICE_PREVIEW_TVA}>{t('billing.vatNote')}</div>

                {/* Payment conditions */}
                {paymentConditions.length > 0 && (
                  <div className={INVOICE_PREVIEW_PAYMENT_CONDITIONS}>
                    <div className={INVOICE_PREVIEW_PAYMENT_CONDITIONS_TITLE}>
                      {t('billing.paymentConditions')} :
                    </div>
                    <div className={INVOICE_PREVIEW_PAYMENT_CONDITIONS_TEXT}>
                      {paymentConditions.map((payment, index) => (
                        <div key={`payment-${index}`}>{payment}</div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Signature at bottom right */}
                {signaturePreview && (
                  <div className={INVOICE_PREVIEW_SIGNATURE}>
                    <img src={signaturePreview} alt={t('common.signature')} />
                  </div>
                )}

                {/* SIRET and ADELI at bottom center */}
                {(practitioner?.siret || practitioner?.adeli) && (
                  <div className={INVOICE_PREVIEW_FOOTER}>
                    {practitioner.siret && (
                      <div className={INVOICE_PREVIEW_FOOTER_ITEM}>
                        <strong>SIRET :</strong> {practitioner.siret}
                      </div>
                    )}
                    {practitioner.adeli && (
                      <div className={INVOICE_PREVIEW_FOOTER_ITEM}>
                        <strong>ADELI :</strong> {practitioner.adeli}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
          <div
            style={{ marginTop: '1.5rem', paddingTop: '1.5rem', borderTop: '1px solid #e0e0e0' }}
          >
            <label
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '0.5rem',
                marginBottom: '1rem',
                cursor: 'pointer',
                fontSize: '0.9rem',
              }}
            >
              <input
                type="checkbox"
                checked={sendByEmail}
                onChange={e => setSendByEmail(e.target.checked)}
              />
              {t('email.sendAfterSave')}
            </label>
            <Button type="button" variant="success" className="w-full" onClick={handleGeneratePDF}>
              {t('billing.generatePDF')}
            </Button>
          </div>
        </div>
      </div>

      <ContextMenu
        x={contextMenu?.x || 0}
        y={contextMenu?.y || 0}
        isOpen={contextMenu !== null}
        onClose={() => setContextMenu(null)}
        onEdit={() => contextMenu && handleEditAppointment(contextMenu.appointmentId)}
      />

      <EditAppointmentModal
        appointment={editingAppointment}
        isOpen={editingAppointment !== null}
        onClose={() => setEditingAppointment(null)}
        onSave={handleAppointmentUpdated}
      />

      <CreateAppointmentModal
        isOpen={showCreateModal}
        onClose={() => setShowCreateModal(false)}
        onSave={handleCreateAppointment}
        patients={patients}
        defaultPatientId={selectedPatientId || createdPatientId || undefined}
        defaultPatientName={
          selectedPatient
            ? `${selectedPatient.firstName} ${selectedPatient.lastName}`
            : createdPatientId
              ? (() => {
                  const createdPatient = patients.find(p => p.id === createdPatientId);
                  return createdPatient
                    ? `${createdPatient.firstName} ${createdPatient.lastName}`
                    : undefined;
                })()
              : undefined
        }
      />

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
    </div>
  );
};

export default BillingView;
