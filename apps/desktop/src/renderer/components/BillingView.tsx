import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Checkbox from '@mui/material/Checkbox';
import FormControl from '@mui/material/FormControl';
import FormControlLabel from '@mui/material/FormControlLabel';
import FormLabel from '@mui/material/FormLabel';
import Radio from '@mui/material/Radio';
import RadioGroup from '@mui/material/RadioGroup';
import type { SxProps, Theme } from '@mui/material/styles';
import Typography from '@mui/material/Typography';
import React, { useState, useEffect, useCallback } from 'react';
import { useTranslation } from 'react-i18next';

import { createBillingSession, listBillingSessionsPage } from '@/application-client/billing-client';
import { getEmailConfig } from '@/application-client/email-client';
import { getNextInvoiceIdentifier, listInvoicesPage } from '@/application-client/invoices-client';
import { createPatient, getPatientById } from '@/application-client/patients-client';
import { generatePdf, savePdf } from '@/application-client/pdf-client';
import {
  getPractitioner,
  getPractitionerSignature,
} from '@/application-client/practitioner-client';
import { FeaturePageLayout } from '@/components/layout/FeaturePageLayout';
import { useDebouncedPatientOptions } from '@/hooks/use-debounced-patient-options';
import {
  COMMERCIAL_ACCESS_CHANGED_EVENT,
  readCommercialAccessSnapshot,
} from '@/lib/commercial-access';
import { layoutSx } from '@/lib/layout-sx';
import { pageLayoutSx } from '@/lib/page-layout-sx';

import type { Patient, BillingSession, Practitioner } from '../../shared/types';
import { CommercialFeatureKey, PaymentMethod, PaymentStatus } from '../../shared/types';
import type { ManualRecipientInfo, RecipientDisplayFields } from '../../shared/types/pdf';
import { DEFAULT_RECIPIENT_DISPLAY_FIELDS } from '../../shared/types/pdf';
import { useAppShell } from '../contexts/AppShellContext';
import { useNotificationContext } from '../contexts/NotificationContext';
import { getResolvedEmailTemplate, splitFullName } from '../utils/emailTemplates';
import {
  parseRecipientTopInfoHtml,
  sanitizeRecipientTopInfoHtml,
} from '../utils/parseRecipientTopInfoHtml';

import ContextMenu from './ContextMenu';
import CreateAppointmentModal from './CreateAppointmentModal';
import EditAppointmentModal from './EditAppointmentModal';
import EmailComposeModal from './EmailComposeModal';
import { Badge, DatePicker, EmptyState, RichTextEditor, SearchableSelect } from './shared';
import ProBadge from './shared/ProBadge';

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

const BILLING_SESSIONS_PAGE_SIZE = 100;
const BILLING_INVOICE_LINKS_PAGE_SIZE = 100;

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

const BillingView: React.FC = () => {
  const { t, i18n } = useTranslation();
  const { showSuccess, showError } = useNotificationContext();
  const { navigateToPatientDetail } = useAppShell();
  const [selectedPatientId, setSelectedPatientId] = useState<number | null>(null);
  const [patientSearchQuery, setPatientSearchQuery] = useState<string>('');
  const {
    debouncedSearchQuery,
    optionPatients,
    filteredSelectPatients,
    selectedPatient,
    directoryTotalCount,
    refreshPatientOptions,
  } = useDebouncedPatientOptions(patientSearchQuery, selectedPatientId);
  const [periodStart, setPeriodStart] = useState<string>('');
  const [periodEnd, setPeriodEnd] = useState<string>('');
  const [allAppointments, setAllAppointments] = useState<BillingSession[]>([]);
  const [billingSessionsPage, setBillingSessionsPage] = useState(0);
  const [billingSessionsTotalCount, setBillingSessionsTotalCount] = useState(0);
  const [invoiceLinksTruncated, setInvoiceLinksTruncated] = useState(false);
  const [invoiceLinksTotalCount, setInvoiceLinksTotalCount] = useState(0);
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
    patientDisplayName?: string;
    documentType?: 'invoice';
    documentIdentifier?: string;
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

  const loadPractitioner = async () => {
    try {
      const loadedPractitioner = await getPractitioner();
      setPractitioner(loadedPractitioner);

      // Load signature if available
      if (loadedPractitioner?.signaturePath) {
        try {
          const signatureData = await getPractitionerSignature();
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
      const identifier = await getNextInvoiceIdentifier();
      console.log('BillingView - Loaded preview invoice identifier:', identifier);
      setPreviewInvoiceIdentifier(identifier);
    } catch (error) {
      console.error('Error loading preview invoice identifier:', error);
    }
  };

  const refreshBillingSessions = useCallback(
    async (pageOverride?: number): Promise<void> => {
      const patientIdToUse = recipientMode === 'patient' ? selectedPatientId : createdPatientId;
      if (!patientIdToUse) {
        return;
      }
      const page = pageOverride ?? billingSessionsPage;
      try {
        const pageResult = await listBillingSessionsPage({
          patientId: patientIdToUse,
          patientNameQuery: '',
          dateFrom: periodStart.trim(),
          dateTo: periodEnd.trim(),
          page,
          pageSize: BILLING_SESSIONS_PAGE_SIZE,
        });
        setAllAppointments(
          pageResult.sessions.map(({ patient: _patient, ...session }) => session as BillingSession)
        );
        setBillingSessionsTotalCount(pageResult.totalCount);
      } catch (error) {
        console.error('Error loading sessions:', error);
        showError(t('appointments.loadError'));
      }
    },
    [
      billingSessionsPage,
      recipientMode,
      selectedPatientId,
      createdPatientId,
      periodStart,
      periodEnd,
      showError,
      t,
    ]
  );

  const loadInvoicesForPatient = async (patientId: number) => {
    try {
      const pageResult = await listInvoicesPage({
        patientId,
        patientNameQuery: '',
        createdFrom: '',
        createdTo: '',
        page: 0,
        pageSize: BILLING_INVOICE_LINKS_PAGE_SIZE,
      });
      setInvoiceLinksTruncated(pageResult.totalCount > pageResult.invoices.length);
      setInvoiceLinksTotalCount(pageResult.totalCount);
      const appointmentToInvoices = new Map<number, AppointmentInvoiceInfo[]>();
      pageResult.invoices.forEach(invoice => {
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
    loadPractitioner();
    loadPreviewInvoiceIdentifier();
  }, []);

  useEffect(() => {
    setBillingSessionsPage(0);
  }, [selectedPatientId, createdPatientId, recipientMode, periodStart, periodEnd]);

  useEffect(() => {
    const patientIdToUse = recipientMode === 'patient' ? selectedPatientId : createdPatientId;
    if (!patientIdToUse) {
      setAllAppointments([]);
      setBillingSessionsTotalCount(0);
      setSelectedSessions([]);
      setAppointmentInvoices(new Map());
      setInvoiceLinksTruncated(false);
      setInvoiceLinksTotalCount(0);
      return;
    }
    void refreshBillingSessions();
  }, [
    billingSessionsPage,
    selectedPatientId,
    createdPatientId,
    recipientMode,
    periodStart,
    periodEnd,
    refreshBillingSessions,
  ]);

  useEffect(() => {
    const patientIdToUse = recipientMode === 'patient' ? selectedPatientId : createdPatientId;
    if (!patientIdToUse) {
      return;
    }
    void loadInvoicesForPatient(patientIdToUse);
  }, [selectedPatientId, createdPatientId, recipientMode]);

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

    const patientIdToUse = recipientMode === 'patient' ? selectedPatientId : createdPatientId;
    if (patientIdToUse) {
      await refreshBillingSessions();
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
      await createBillingSession({
        ...appointmentData,
        patientId: patientIdToUse,
      });

      setShowCreateModal(false);
      showSuccess(t('appointments.createSuccess'));

      setBillingSessionsPage(0);
      await refreshBillingSessions(0);
    } catch (error) {
      console.error('Error creating appointment:', error);
      showError(t('appointments.createError'));
    }
  };

  const filteredAppointments = React.useMemo((): BillingSession[] => {
    return allAppointments.filter(
      appointment =>
        appointment.cancelled !== true &&
        (appointment.noShow !== true || appointment.paymentStatus === PaymentStatus.PAID)
    );
  }, [allAppointments]);

  const billingSessionsTotalPages = Math.max(
    1,
    Math.ceil(billingSessionsTotalCount / BILLING_SESSIONS_PAGE_SIZE)
  );
  const billingSessionsClampedPage = Math.min(
    billingSessionsPage,
    Math.max(0, billingSessionsTotalPages - 1)
  );

  useEffect(() => {
    if (billingSessionsPage !== billingSessionsClampedPage) {
      setBillingSessionsPage(billingSessionsClampedPage);
    }
  }, [billingSessionsPage, billingSessionsClampedPage]);

  const toggleSelectAll = (checked: boolean) => {
    const filtered = filteredAppointments;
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

  const handleOpenNewAppointmentForBilling = async () => {
    if (recipientMode === 'manual' && manualRecipient.name && !createdPatientId) {
      try {
        const nameParts = manualRecipient.name.trim().split(/\s+/);
        const firstName = nameParts.length > 1 ? nameParts[0] : '';
        const lastName = nameParts.length > 1 ? nameParts.slice(1).join(' ') : manualRecipient.name;

        const newPatient = await createPatient({
          firstName: firstName || 'N/A',
          lastName,
          address: manualRecipient.address,
          postalCode: manualRecipient.postalCode,
          city: manualRecipient.city,
        });

        setCreatedPatientId(newPatient.id!);
        await refreshPatientOptions();
        setRecipientMode('patient');
        setSelectedPatientId(newPatient.id!);
        showSuccess(t('patients.createSuccess'));
      } catch (error) {
        console.error('Error creating patient from manual recipient:', error);
        showError(t('patients.saveError'));
        return;
      }
    }
    setShowCreateModal(true);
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

    let patient: Patient | undefined =
      recipientMode === 'patient' && selectedPatientId != null ? selectedPatient : undefined;

    // If manual mode and we have manual recipient info, create or get patient
    if (recipientMode === 'manual' && manualRecipient.name) {
      try {
        // Check if we already created a patient for this manual recipient
        if (createdPatientId) {
          patient =
            selectedPatient?.id === createdPatientId
              ? selectedPatient
              : await getPatientById(createdPatientId);
        } else {
          // Create a new patient from manual recipient info
          // Parse name: if it contains a space, split it; otherwise use as lastName
          const nameParts = manualRecipient.name.trim().split(/\s+/);
          const firstName = nameParts.length > 1 ? nameParts[0] : '';
          const lastName =
            nameParts.length > 1 ? nameParts.slice(1).join(' ') : manualRecipient.name;

          const newPatient = await createPatient({
            firstName: firstName || 'N/A',
            lastName: lastName,
            address: manualRecipient.address,
            postalCode: manualRecipient.postalCode,
            city: manualRecipient.city,
          });

          setCreatedPatientId(newPatient.id!);
          patient = newPatient;

          // Refresh picker page and switch to patient mode
          await refreshPatientOptions();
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

    if (recipientMode === 'patient' && patient == null && selectedPatientId != null) {
      patient = await getPatientById(selectedPatientId);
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
        invoiceIdentifier = await getNextInvoiceIdentifier();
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
      patient ||
      (createdPatientId
        ? selectedPatient?.id === createdPatientId
          ? selectedPatient
          : await getPatientById(createdPatientId)
        : undefined);

    const recipientTopInfoSegments = recipientTopInfo.trim()
      ? parseRecipientTopInfoHtml(sanitizeRecipientTopInfoHtml(recipientTopInfo))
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
      const result = await generatePdf(billingInfo);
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
          patient ||
          (createdPatientId
            ? selectedPatient?.id === createdPatientId
              ? selectedPatient
              : await getPatientById(createdPatientId)
            : undefined);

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

        const saveResult = await savePdf(result.path, invoiceData);
        if (saveResult.success && !saveResult.cancelled && saveResult.path) {
          showSuccess(t('billing.generateSuccess'), saveResult.path);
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
              const emailConfig = await getEmailConfig();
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
                  patientDisplayName: patientName,
                  documentType: 'invoice',
                  documentIdentifier: vars.identifier || undefined,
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

  const recipientTopInfoPreviewLines = React.useMemo(
    () => parseRecipientTopInfoHtml(sanitizeRecipientTopInfoHtml(recipientTopInfo)),
    [recipientTopInfo]
  );
  const totalAmount = selectedSessions.reduce((sum, s) => sum + s.price, 0);
  const _totalDuration = selectedSessions.reduce((sum, s) => sum + s.duration, 0);
  const sortedSessions = [...selectedSessions].sort(
    (a, b) => new Date(a.date).getTime() - new Date(b.date).getTime()
  );
  const paymentConditions = generatePaymentConditions(t, sortedSessions, i18n.language);

  return (
    <FeaturePageLayout>
      <Box sx={pageLayoutSx.billingContainer}>
        <Box
          sx={[
            pageLayoutSx.contentSurface,
            pageLayoutSx.billingSelectionSidebar,
            { maxHeight: 'none' },
          ]}
        >
          <Typography component="h2" sx={pageLayoutSx.featurePageSectionTitle}>
            {t('billing.recipient')}
          </Typography>
          <Box
            component="form"
            sx={{
              width: '100%',
              maxWidth: '100%',
              display: 'flex',
              flexDirection: 'column',
              flex: '0 0 auto',
              minHeight: 0,
              minWidth: 0,
            }}
          >
            <Box sx={pageLayoutSx.billingSelectionFormScroll}>
              <FormControl component="fieldset" variant="standard" sx={layoutSx.formGroup}>
                <FormLabel
                  component="legend"
                  sx={{ mb: 1, fontWeight: 500, color: 'text.primary' }}
                >
                  {t('quotes.recipientMode')}
                </FormLabel>
                <RadioGroup
                  row
                  name="billing-recipientMode"
                  value={recipientMode}
                  onChange={(_e, value) => {
                    if (value === 'patient') {
                      setRecipientMode('patient');
                      setManualRecipient({ name: '', address: '', postalCode: '', city: '' });
                      setCreatedPatientId(null);
                      return;
                    }
                    setRecipientMode('manual');
                    setSelectedPatientId(null);
                    setCreatedPatientId(null);
                    setRecipientDisplayFields({ ...DEFAULT_RECIPIENT_DISPLAY_FIELDS });
                  }}
                  sx={{ gap: 2, mt: 1 }}
                >
                  <FormControlLabel
                    value="patient"
                    control={<Radio size="small" />}
                    label={t('quotes.fromPatient')}
                  />
                  <FormControlLabel
                    value="manual"
                    control={<Radio size="small" />}
                    label={t('quotes.manualEntry')}
                  />
                </RadioGroup>
              </FormControl>

              {recipientMode === 'patient' ? (
                <>
                  <SearchableSelect
                    id="generate-patient"
                    label={t('common.patient')}
                    placeholder={t('billing.selectPatient')}
                    searchPlaceholder={t('patients.searchPlaceholder')}
                    value={selectedPatientId}
                    options={filteredSelectPatients.map(p => ({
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
                    skipBuiltInOptionFilter
                    emptyMessage={
                      directoryTotalCount === 0 && debouncedSearchQuery === ''
                        ? t('patients.noPatients')
                        : t('patients.noPatientsFound', { query: patientSearchQuery.trim() || '…' })
                    }
                  />
                  {selectedPatientId && (
                    <Box sx={layoutSx.formGroup}>
                      <Typography
                        component="label"
                        sx={{ mb: 1, display: 'block', fontWeight: 500, color: 'text.primary' }}
                      >
                        {t('quotes.displayFieldsLabel')}
                      </Typography>
                      <Box sx={layoutSx.uiFormChoiceWrap}>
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
                          <FormControlLabel
                            key={field}
                            control={
                              <Checkbox
                                size="small"
                                checked={recipientDisplayFields[field] ?? false}
                                onChange={e =>
                                  setRecipientDisplayFields(prev => ({
                                    ...prev,
                                    [field]: e.target.checked,
                                  }))
                                }
                              />
                            }
                            label={t(labelKey)}
                            sx={{ m: 0 }}
                          />
                        ))}
                      </Box>
                    </Box>
                  )}
                </>
              ) : (
                <>
                  <Box sx={layoutSx.formGroup}>
                    <label htmlFor="manual-name">{t('quotes.recipientName')}</label>
                    <Box
                      component="textarea"
                      id="manual-name"
                      rows={3}
                      value={manualRecipient.name || ''}
                      onChange={e =>
                        setManualRecipient({ ...manualRecipient, name: e.target.value })
                      }
                      placeholder={t('quotes.recipientNamePlaceholder')}
                      sx={layoutSx.formControlMultiline}
                    />
                  </Box>
                  <Box sx={layoutSx.formGroup}>
                    <label htmlFor="manual-address">{t('patients.address')}</label>
                    <Box
                      component="input"
                      type="text"
                      id="manual-address"
                      value={manualRecipient.address || ''}
                      onChange={e =>
                        setManualRecipient({ ...manualRecipient, address: e.target.value })
                      }
                      placeholder={t('patients.address')}
                      sx={layoutSx.formControl}
                    />
                  </Box>
                  <Box sx={layoutSx.formRow}>
                    <Box sx={layoutSx.formGroup}>
                      <label htmlFor="manual-postalCode">{t('patients.postalCode')}</label>
                      <Box
                        component="input"
                        type="text"
                        id="manual-postalCode"
                        value={manualRecipient.postalCode || ''}
                        onChange={e =>
                          setManualRecipient({ ...manualRecipient, postalCode: e.target.value })
                        }
                        placeholder={t('patients.postalCode')}
                        sx={layoutSx.formControl}
                      />
                    </Box>
                    <Box sx={layoutSx.formGroup}>
                      <label htmlFor="manual-city">{t('patients.city')}</label>
                      <Box
                        component="input"
                        type="text"
                        id="manual-city"
                        value={manualRecipient.city || ''}
                        onChange={e =>
                          setManualRecipient({ ...manualRecipient, city: e.target.value })
                        }
                        placeholder={t('patients.city')}
                        sx={layoutSx.formControl}
                      />
                    </Box>
                  </Box>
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
              <Box
                sx={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
                  gap: 1,
                  minWidth: 0,
                }}
              >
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
              </Box>
            </Box>
            <Box
              sx={{
                flex: '0 0 auto',
                minHeight: 'auto',
                mt: 2,
                mb: 0,
                borderTop: '1px solid',
                borderColor: 'divider',
                pt: 2,
                display: 'flex',
                flexDirection: 'column',
              }}
            >
              <Box
                sx={{ display: 'flex', flexDirection: 'column', gap: 1.5, width: '100%', mb: 1.5 }}
              >
                <Typography
                  variant="subtitle2"
                  sx={{ m: 0, fontWeight: 600, color: 'text.primary' }}
                >
                  {t('billing.appointmentsPeriodTitle')}
                </Typography>
                {invoiceLinksTruncated ? (
                  <Typography variant="caption" color="text.secondary" component="p" sx={{ m: 0 }}>
                    {t('billing.invoiceLinksPartialNote', {
                      shown: BILLING_INVOICE_LINKS_PAGE_SIZE,
                      total: invoiceLinksTotalCount,
                    })}
                  </Typography>
                ) : null}
                {(recipientMode === 'patient' && selectedPatientId) ||
                (recipientMode === 'manual' && Boolean(manualRecipient.name?.trim())) ? (
                  <Button
                    type="button"
                    variant="contained"
                    color="primary"
                    sx={{ width: '100%' }}
                    onClick={() => void handleOpenNewAppointmentForBilling()}
                  >
                    {t('appointments.newAppointment')}
                  </Button>
                ) : null}
                {filteredAppointments.length > 0 ? (
                  <FormControlLabel
                    control={
                      <Checkbox
                        checked={
                          filteredAppointments.length > 0 &&
                          filteredAppointments.every(a => selectedSessions.some(s => s.id === a.id))
                        }
                        onChange={e => toggleSelectAll(e.target.checked)}
                      />
                    }
                    label={
                      <Typography component="span" sx={{ fontWeight: 700 }}>
                        {t('billing.selectAll')} ({filteredAppointments.length}{' '}
                        {t('billing.appointments')})
                      </Typography>
                    }
                    sx={{ m: 0 }}
                  />
                ) : null}
              </Box>
              <Box sx={{ flex: '0 0 auto', minHeight: 'auto', overflowY: 'visible' }}>
                {recipientMode === 'patient' && !selectedPatientId ? (
                  <EmptyState variant="inline" description={t('billing.selectPatient')} />
                ) : filteredAppointments.length === 0 ? (
                  <EmptyState
                    variant="inline"
                    description={t('appointments.noAppointmentsFiltered')}
                  />
                ) : (
                  <>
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

                      const appointmentRowSx: SxProps<Theme> = [
                        pageLayoutSx.appointmentCheckboxItem,
                        isSelected && pageLayoutSx.appointmentCheckboxItemSelected,
                        isBilled && pageLayoutSx.appointmentCheckboxItemBilled,
                      ].filter(Boolean) as SxProps<Theme>;
                      return (
                        <Box
                          key={appointment.id}
                          sx={appointmentRowSx}
                          onClick={() => appointment.id && toggleAppointment(appointment.id)}
                          onKeyDown={event => {
                            if (event.key === 'Enter' || event.key === ' ') {
                              event.preventDefault();
                              if (appointment.id) {
                                toggleAppointment(appointment.id);
                              }
                            }
                          }}
                          onContextMenu={(e: React.MouseEvent) =>
                            appointment.id && handleContextMenu(e, appointment.id)
                          }
                          role="button"
                          tabIndex={0}
                          aria-label={`${formattedDate} - ${appointment.price.toFixed(2)} euros`}
                        >
                          <Checkbox
                            checked={isSelected}
                            onChange={() => appointment.id && toggleAppointment(appointment.id)}
                            onClick={(e: React.MouseEvent) => e.stopPropagation()}
                            inputProps={{
                              'aria-label': `${formattedDate} — ${appointment.price.toFixed(2)} €`,
                            }}
                            sx={{ mt: 0.5, alignSelf: 'flex-start' }}
                          />
                          <Box sx={pageLayoutSx.appointmentCheckboxContent}>
                            <Box sx={layoutSx.uiCluster}>
                              <Typography component="strong" sx={{ fontWeight: 700 }}>
                                {formattedDate}
                              </Typography>
                              {appointment.cancelled && (
                                <Badge variant="cancelled">{t('appointments.cancelled')}</Badge>
                              )}
                              {appointment.noShow === true && appointment.cancelled !== true && (
                                <Badge variant="unpaid">{t('appointments.noShow')}</Badge>
                              )}
                              {!appointment.cancelled &&
                                appointment.paymentStatus === PaymentStatus.PAID && (
                                  <Badge variant="paid">{t('invoices.paid')}</Badge>
                                )}
                              {isBilled && (
                                <Badge
                                  variant="billed"
                                  title={t('invoices.billedIn', { count: invoiceInfo!.length })}
                                >
                                  ✓ {t('invoices.billed')}
                                </Badge>
                              )}
                            </Box>
                            <Box sx={pageLayoutSx.appointmentMeta}>
                              <span>
                                {t('common.duration')}: {appointment.duration} {t('invoices.min')}
                              </span>
                              {appointment.notes && <span>• {appointment.notes}</span>}
                            </Box>
                            {isBilled && invoiceInfo && (
                              <Box sx={pageLayoutSx.appointmentInvoiceInfo}>
                                {invoiceInfo.map((info, idx) => {
                                  const invoiceDate = new Date(info.invoiceDate);
                                  return (
                                    <Badge key={idx} variant="invoiceRef">
                                      {t('invoices.invoice')} #{info.invoiceId} (
                                      {invoiceDate.toLocaleDateString('fr-FR', {
                                        day: '2-digit',
                                        month: '2-digit',
                                        year: 'numeric',
                                      })}
                                      )
                                    </Badge>
                                  );
                                })}
                              </Box>
                            )}
                          </Box>
                          <Box sx={pageLayoutSx.appointmentPrice}>
                            {appointment.price.toFixed(2)} €
                          </Box>
                        </Box>
                      );
                    })}
                  </>
                )}
              </Box>
              {(recipientMode === 'patient' ? selectedPatientId : createdPatientId) &&
              billingSessionsTotalCount > 0 ? (
                <Box
                  sx={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    alignItems: 'center',
                    gap: 1,
                    mt: 1,
                    flexShrink: 0,
                  }}
                >
                  <Typography variant="caption" color="text.secondary">
                    {t('billing.sessionsPaginationSummary', {
                      total: billingSessionsTotalCount,
                      page: billingSessionsClampedPage + 1,
                      pages: billingSessionsTotalPages,
                    })}
                  </Typography>
                  {billingSessionsTotalPages > 1 ? (
                    <>
                      <Button
                        type="button"
                        variant="outlined"
                        color="secondary"
                        size="small"
                        onClick={() => setBillingSessionsPage(prev => Math.max(0, prev - 1))}
                        disabled={billingSessionsClampedPage === 0}
                      >
                        {t('appointments.paginationPrev')}
                      </Button>
                      <Button
                        type="button"
                        variant="outlined"
                        color="secondary"
                        size="small"
                        onClick={() =>
                          setBillingSessionsPage(prev =>
                            Math.min(billingSessionsTotalPages - 1, prev + 1)
                          )
                        }
                        disabled={billingSessionsClampedPage >= billingSessionsTotalPages - 1}
                      >
                        {t('appointments.paginationNext')}
                      </Button>
                    </>
                  ) : null}
                </Box>
              ) : null}
              {filteredAppointments.length > 0 &&
              (recipientMode === 'patient'
                ? selectedPatientId != null
                : Boolean(manualRecipient.name?.trim())) ? (
                <Box
                  sx={{
                    mt: 1.5,
                    pt: 1.5,
                    borderTop: '1px solid',
                    borderColor: 'divider',
                    fontSize: '0.95rem',
                    fontWeight: 600,
                    color: 'text.primary',
                    lineHeight: 1.5,
                  }}
                >
                  <strong>
                    {t('billing.total')}: {selectedSessions.length} {t('billing.appointments')}
                  </strong>
                  <br />
                  {t('billing.totalDuration')}:{' '}
                  {selectedSessions.reduce((sum, s) => sum + s.duration, 0)} {t('invoices.min')}
                  <br />
                  {t('billing.totalAmount')}:{' '}
                  {selectedSessions.reduce((sum, s) => sum + s.price, 0).toFixed(2)} €
                </Box>
              ) : null}
            </Box>
          </Box>
        </Box>

        <Box sx={[pageLayoutSx.contentSurface, pageLayoutSx.billingGenerateSection]}>
          <Typography component="h2" sx={pageLayoutSx.featurePageSectionTitle}>
            {t('billing.generateInvoice')}
          </Typography>
          <Box sx={pageLayoutSx.invoicePreview}>
            {(recipientMode === 'patient' && !selectedPatientId) ||
            selectedSessions.length === 0 ? (
              <Box sx={{ flex: 1, minHeight: 0, display: 'flex', alignItems: 'center' }}>
                <EmptyState
                  variant="inline"
                  description={
                    recipientMode === 'patient'
                      ? t('billing.selectPatient')
                      : t('billing.noAppointmentsSelected')
                  }
                />
              </Box>
            ) : (
              <Box sx={pageLayoutSx.invoicePreviewContent}>
                {/* Invoice number at top center */}
                <Box sx={pageLayoutSx.invoicePreviewHeader}>
                  <Typography component="h2" sx={pageLayoutSx.invoicePreviewNumber}>
                    {previewInvoiceIdentifier
                      ? previewInvoiceIdentifier.toUpperCase()
                      : t('billing.invoice')}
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
                    {recipientTopInfoPreviewLines.length > 0 && (
                      <Box component="div" sx={pageLayoutSx.invoicePreviewRecipientTopInfo}>
                        {recipientTopInfoPreviewLines.map((line, lineIndex) => (
                          <Box component="div" key={`recipient-top-info-${lineIndex}`}>
                            {line.map((segment, segmentIndex) => (
                              <Box
                                component={segment.bold ? 'strong' : 'span'}
                                key={`recipient-top-info-${lineIndex}-${segmentIndex}`}
                              >
                                {segment.text}
                              </Box>
                            ))}
                          </Box>
                        ))}
                      </Box>
                    )}
                    {recipientMode === 'patient' && selectedPatient ? (
                      <>
                        {recipientDisplayFields.name && (
                          <Box sx={pageLayoutSx.invoicePreviewRecipientName}>
                            {selectedPatient.firstName} {selectedPatient.lastName}
                          </Box>
                        )}
                        {recipientDisplayFields.address && selectedPatient.address && (
                          <Box sx={pageLayoutSx.invoicePreviewRecipientText}>
                            {selectedPatient.address}
                          </Box>
                        )}
                        {recipientDisplayFields.postalCodeCity &&
                          selectedPatient.postalCode &&
                          selectedPatient.city && (
                            <Box sx={pageLayoutSx.invoicePreviewRecipientText}>
                              {selectedPatient.postalCode} {selectedPatient.city}
                            </Box>
                          )}
                        {recipientDisplayFields.phone && selectedPatient.phone && (
                          <Box sx={pageLayoutSx.invoicePreviewRecipientText}>
                            {selectedPatient.phone}
                          </Box>
                        )}
                        {recipientDisplayFields.email && selectedPatient.email && (
                          <Box sx={pageLayoutSx.invoicePreviewRecipientText}>
                            {selectedPatient.email}
                          </Box>
                        )}
                        {recipientDisplayFields.socialSecurityNumber &&
                          selectedPatient.socialSecurityNumber && (
                            <Box sx={pageLayoutSx.invoicePreviewRecipientText}>
                              {selectedPatient.socialSecurityNumber}
                            </Box>
                          )}
                        {recipientDisplayFields.dateOfBirth && selectedPatient.dateOfBirth && (
                          <Box sx={pageLayoutSx.invoicePreviewRecipientText}>
                            {selectedPatient.dateOfBirth}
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

                {/* Table: DESCRIPTION, DATE, Prix unitaire, Montant HT */}
                <Box sx={pageLayoutSx.invoicePreviewTableContainer}>
                  <Box sx={pageLayoutSx.invoicePreviewTableHeader}>
                    <Box sx={pageLayoutSx.invoicePreviewColDesc}>{t('billing.description')}</Box>
                    <Box sx={pageLayoutSx.invoicePreviewColDate}>{t('invoices.date')}</Box>
                    <Box sx={pageLayoutSx.invoicePreviewColPrice}>{t('billing.unitPrice')}</Box>
                    <Box sx={pageLayoutSx.invoicePreviewColAmount}>{t('billing.amountHT')}</Box>
                  </Box>
                  <Box sx={pageLayoutSx.invoicePreviewTableBody}>
                    {sortedSessions.map(session => {
                      const date = new Date(session.date);
                      const dateText = date.toLocaleDateString('fr-FR', {
                        day: '2-digit',
                        month: '2-digit',
                        year: '2-digit',
                      });
                      return (
                        <Box key={session.id} sx={pageLayoutSx.invoicePreviewTableRow}>
                          <Box sx={pageLayoutSx.invoicePreviewColDesc}>
                            {t('billing.consultation')}
                          </Box>
                          <Box sx={pageLayoutSx.invoicePreviewColDate}>{dateText}</Box>
                          <Box sx={pageLayoutSx.invoicePreviewColPrice}>
                            {session.price.toFixed(2)}
                          </Box>
                          <Box sx={pageLayoutSx.invoicePreviewColAmount}>
                            {session.price.toFixed(2)}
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

                {/* Payment conditions */}
                {paymentConditions.length > 0 && (
                  <Box sx={pageLayoutSx.invoicePreviewPaymentConditions}>
                    <Box sx={pageLayoutSx.invoicePreviewPaymentConditionsTitle}>
                      {t('billing.paymentConditions')} :
                    </Box>
                    <Box sx={pageLayoutSx.invoicePreviewPaymentConditionsText}>
                      {paymentConditions.map((payment, index) => (
                        <div key={`payment-${index}`}>{payment}</div>
                      ))}
                    </Box>
                  </Box>
                )}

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
          <Box sx={layoutSx.uiSectionDividerTop}>
            {!canAccessIntegrations && (
              <Box sx={{ mb: 1 }}>
                <ProBadge size="default" sx={{ mb: 0.75 }} />
                <Typography component="p" sx={layoutSx.settingsDescription}>
                  {t('commercialAccess.lockedDescription')}
                </Typography>
              </Box>
            )}
            <FormControlLabel
              sx={{
                mb: 2,
                alignItems: 'center',
                '& .MuiFormControlLabel-label': {
                  display: 'flex',
                  alignItems: 'center',
                },
                opacity: canAccessIntegrations ? 1 : 0.65,
                cursor: canAccessIntegrations ? 'pointer' : 'not-allowed',
              }}
              control={
                <Checkbox
                  size="small"
                  checked={sendByEmail}
                  onChange={e => setSendByEmail(e.target.checked)}
                  disabled={!canAccessIntegrations}
                />
              }
              label={
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
                  <Typography component="span" variant="body2" color="text.primary">
                    {t('email.sendAfterSave')}
                  </Typography>
                  {!canAccessIntegrations ? <ProBadge size="compact" /> : null}
                </Box>
              }
            />
            <Button
              type="button"
              variant="contained"
              color="success"
              sx={{ width: '100%' }}
              onClick={handleGeneratePDF}
            >
              {t('billing.generatePDF')}
            </Button>
          </Box>
        </Box>
      </Box>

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
        onViewPatient={navigateToPatientDetail}
      />

      <CreateAppointmentModal
        isOpen={showCreateModal}
        onClose={() => setShowCreateModal(false)}
        onSave={handleCreateAppointment}
        patients={[...optionPatients]}
        defaultPatientId={selectedPatientId || createdPatientId || undefined}
        defaultPatientName={
          selectedPatient ? `${selectedPatient.firstName} ${selectedPatient.lastName}` : undefined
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
          patientDisplayName={emailModalDefaults.patientDisplayName}
          documentType={emailModalDefaults.documentType}
          documentIdentifier={emailModalDefaults.documentIdentifier}
        />
      )}
    </FeaturePageLayout>
  );
};

export default BillingView;
