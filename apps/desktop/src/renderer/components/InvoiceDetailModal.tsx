import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableFooter from '@mui/material/TableFooter';
import TableHead from '@mui/material/TableHead';
import TableRow from '@mui/material/TableRow';
import Typography from '@mui/material/Typography';
import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { getBillingSessionById } from '@/application-client/billing-client';
import { getPatientById } from '@/application-client/patients-client';
import { showItemInFolder } from '@/application-client/shell-client';
import { layoutSx, pageLayoutSx } from '@/lib/layout-sx';

import type { BillingSession, Invoice } from '../../shared/types';
import { PaymentStatus, PaymentMethod } from '../../shared/types';
import { getResolvedEmailTemplate, splitFullName } from '../utils/emailTemplates';

import EditAppointmentModal from './EditAppointmentModal';
import EmailComposeModal from './EmailComposeModal';
import { Badge, ConfirmDialog } from './shared';

interface InvoiceDetailModalProps {
  invoice: Invoice | null;
  isOpen: boolean;
  onClose: () => void;
  onResave: (invoiceId: number) => void;
  onDelete: (invoiceId: number) => void;
  onViewPatient?: (patientId: number) => void;
}

const InvoiceDetailModal: React.FC<InvoiceDetailModalProps> = ({
  invoice,
  isOpen,
  onClose,
  onResave,
  onDelete,
  onViewPatient,
}) => {
  const { t } = useTranslation();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [showEmailModal, setShowEmailModal] = useState(false);
  const [viewingAppointment, setViewingAppointment] = useState<
    | (BillingSession & {
        patient?: { id?: number; firstName: string; lastName: string };
      })
    | null
  >(null);
  const [emailModalDefaults, setEmailModalDefaults] = useState<{
    to: string;
    subject: string;
    body: string;
    attachmentPath?: string;
    attachmentName?: string;
    patientId?: number;
    patientDisplayName?: string;
    documentType?: 'invoice';
    documentIdentifier?: string;
  }>({ to: '', subject: '', body: '' });

  const handleOpenEmailModal = async () => {
    if (!invoice) return;
    const fullName = invoice.patientName || invoice.manualRecipient?.name || '';
    const { firstName, lastName } = splitFullName(fullName);
    const vars = {
      name: fullName,
      firstName,
      lastName,
      identifier: invoice.invoiceIdentifier || '',
      amount: invoice.totalAmount.toFixed(2),
    };
    let patientEmail = '';
    if (invoice.patientId) {
      try {
        const patient = await getPatientById(invoice.patientId);
        patientEmail = patient?.email ?? '';
      } catch {
        // ignore
      }
    }
    const resolved = await getResolvedEmailTemplate('invoice', vars);
    setEmailModalDefaults({
      to: patientEmail,
      subject:
        resolved?.subject ??
        (invoice.invoiceIdentifier
          ? `${t('invoices.invoice')} ${invoice.invoiceIdentifier}`
          : `${t('invoices.invoice')} - ${invoice.patientName || ''}`),
      body: resolved?.body ?? t('email.defaultInvoiceBody', vars),
      attachmentPath: invoice.savedPath,
      attachmentName: invoice.invoiceIdentifier
        ? `${invoice.invoiceIdentifier}.pdf`
        : `facture-${invoice.patientName || 'document'}.pdf`,
      patientId: invoice.patientId ?? undefined,
      patientDisplayName: fullName || undefined,
      documentType: 'invoice',
      documentIdentifier: invoice.invoiceIdentifier || undefined,
    });
    setShowEmailModal(true);
  };

  if (!isOpen || !invoice) {
    return null;
  }

  const date = new Date(invoice.createdAt);
  const formattedDate = date.toLocaleDateString('fr-FR', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

  const periodText =
    invoice.periodStart && invoice.periodEnd
      ? `${new Date(invoice.periodStart).toLocaleDateString('fr-FR')} - ${new Date(invoice.periodEnd).toLocaleDateString('fr-FR')}`
      : invoice.periodStart
        ? `${t('common.from')} ${new Date(invoice.periodStart).toLocaleDateString('fr-FR')}`
        : '';

  const isPaid = invoice.paymentStatus === PaymentStatus.PAID;
  const paymentMethodLabels: Record<PaymentMethod, string> = {
    [PaymentMethod.CASH]: t('invoices.paymentMethods.cash'),
    [PaymentMethod.CREDIT_CARD]: t('invoices.paymentMethods.credit_card'),
    [PaymentMethod.CHECK]: t('invoices.paymentMethods.check'),
    [PaymentMethod.BANK_TRANSFER]: t('invoices.paymentMethods.bank_transfer'),
    [PaymentMethod.OTHER]: t('invoices.paymentMethods.other'),
  };

  const sortedSessions = [...invoice.sessions].sort(
    (a, b) => new Date(a.date).getTime() - new Date(b.date).getTime()
  );

  const handleSessionClick = async (session: (typeof invoice.sessions)[0]) => {
    if (!session.id) return;
    try {
      const fullSession = await getBillingSessionById(session.id);
      if (fullSession) setViewingAppointment(fullSession);
    } catch {
      // Session may have been deleted, ignore
    }
  };

  return (
    <Box data-modal-backdrop sx={layoutSx.modalBackdrop} onClick={onClose}>
      <Box
        sx={[layoutSx.modalContentPaper, pageLayoutSx.modalContentInvoiceDetailMaxWidth]}
        onClick={e => e.stopPropagation()}
      >
        <Box sx={layoutSx.modalHeader}>
          <Box sx={layoutSx.uiClusterMd}>
            <Typography
              component="h2"
              sx={{ m: 0, fontSize: 'var(--font-size-2xl)', fontWeight: 600 }}
            >
              {t('invoices.detailsTitle')}
            </Typography>
            <Badge variant={isPaid ? 'paid' : 'unpaid'}>
              {isPaid ? t('invoices.paid') : t('invoices.pending')}
            </Badge>
            {isPaid && invoice.paymentMethod && (
              <Badge variant="payment-method">{paymentMethodLabels[invoice.paymentMethod]}</Badge>
            )}
          </Box>
          <Button
            type="button"
            variant="text"
            color="inherit"
            sx={layoutSx.modalCloseButton}
            onClick={onClose}
            aria-label={t('common.close')}
          >
            ×
          </Button>
        </Box>

        <Box sx={pageLayoutSx.invoiceDetailContent}>
          {/* Patient Info */}
          <Box sx={pageLayoutSx.invoiceDetailSection}>
            <Box
              sx={{ mb: 2, display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}
            >
              <Typography component="h3" sx={{ m: 0, fontSize: '1.1rem', fontWeight: 600 }}>
                {t('invoices.patient')}
              </Typography>
              {onViewPatient && invoice.patientId && (
                <Button
                  type="button"
                  variant="contained"
                  color="primary"
                  size="small"
                  onClick={() => {
                    onViewPatient(invoice.patientId!);
                    onClose();
                  }}
                >
                  {t('invoices.viewPatient')}
                </Button>
              )}
            </Box>
            <Box sx={pageLayoutSx.invoiceDetailInfo}>
              {invoice.patientName ? (
                <Typography component="p" variant="body2" sx={{ m: 0 }}>
                  <strong>{t('invoices.name')}:</strong> {invoice.patientName}
                </Typography>
              ) : invoice.manualRecipient?.name ? (
                <>
                  <Typography component="p" variant="body2" sx={{ m: 0 }}>
                    <strong>{t('invoices.name')}:</strong> {invoice.manualRecipient.name}
                  </Typography>
                  {invoice.manualRecipient.address && (
                    <Typography component="p" variant="body2" sx={{ m: 0 }}>
                      {invoice.manualRecipient.address}
                    </Typography>
                  )}
                  {invoice.manualRecipient.postalCode && invoice.manualRecipient.city && (
                    <Typography component="p" variant="body2" sx={{ m: 0 }}>
                      {invoice.manualRecipient.postalCode} {invoice.manualRecipient.city}
                    </Typography>
                  )}
                </>
              ) : (
                <Typography component="p" variant="body2" sx={{ m: 0 }}>
                  <strong>{t('invoices.name')}:</strong> -
                </Typography>
              )}
            </Box>
          </Box>

          {/* Invoice Info */}
          <Box sx={pageLayoutSx.invoiceDetailSection}>
            {invoice.invoiceIdentifier && (
              <Box sx={[pageLayoutSx.invoiceDetailInfo, { mb: 2 }]}>
                <Typography component="p" variant="body2" sx={{ m: 0 }}>
                  <strong>{t('invoices.invoiceIdentifier')}:</strong> {invoice.invoiceIdentifier}
                </Typography>
              </Box>
            )}
            <Typography component="h3" sx={pageLayoutSx.invoiceDetailSectionTitle}>
              {t('invoices.invoiceInfo')}
            </Typography>
            <Box sx={pageLayoutSx.invoiceDetailInfo}>
              {invoice.invoiceIdentifier && (
                <Typography component="p" variant="body2">
                  <strong>{t('invoices.invoiceIdentifier')}:</strong> {invoice.invoiceIdentifier}
                </Typography>
              )}
              <Typography component="p" variant="body2">
                <strong>{t('invoices.creationDate')}:</strong> {formattedDate}
              </Typography>
              {periodText && (
                <Typography component="p" variant="body2">
                  <strong>{t('invoices.period')}:</strong> {periodText}
                </Typography>
              )}
              <Typography component="p" variant="body2">
                <strong>{t('invoices.appointmentCount')}:</strong> {invoice.sessions.length}
              </Typography>
              <Typography component="p" variant="body2">
                <strong>{t('invoices.totalDuration')}:</strong> {invoice.totalDuration}{' '}
                {t('invoices.minutes')}
              </Typography>
              <Typography component="p" variant="body2">
                <strong>{t('invoices.totalAmount')}:</strong> {invoice.totalAmount.toFixed(2)} €
              </Typography>
              {isPaid && invoice.paidAt && (
                <Typography component="p" variant="body2">
                  <strong>{t('invoices.paymentDate')}:</strong>{' '}
                  {new Date(invoice.paidAt).toLocaleDateString('fr-FR', {
                    day: '2-digit',
                    month: '2-digit',
                    year: 'numeric',
                  })}
                </Typography>
              )}
              {invoice.savedPath && (
                <>
                  <Typography component="p" variant="body2">
                    <strong>{t('invoices.file')}:</strong> {invoice.savedPath}
                  </Typography>
                  <Button
                    type="button"
                    variant="outlined"
                    color="secondary"
                    size="small"
                    onClick={() => void showItemInFolder(invoice.savedPath!)}
                  >
                    {t('invoices.openFile')}
                  </Button>
                </>
              )}
            </Box>
          </Box>

          {/* Sessions List */}
          <Box sx={pageLayoutSx.invoiceDetailSection}>
            <Typography component="h3" sx={pageLayoutSx.invoiceDetailSectionTitle}>
              {t('invoices.appointmentsList')}
            </Typography>
            <Box sx={pageLayoutSx.invoiceDetailSessions}>
              <Table sx={pageLayoutSx.invoiceDetailTable} size="small">
                <TableHead sx={pageLayoutSx.invoiceDetailThead}>
                  <TableRow>
                    <TableCell component="th" sx={pageLayoutSx.invoiceDetailTh}>
                      {t('invoices.date')}
                    </TableCell>
                    <TableCell component="th" sx={pageLayoutSx.invoiceDetailTh}>
                      {t('invoices.duration')}
                    </TableCell>
                    <TableCell component="th" sx={pageLayoutSx.invoiceDetailTh}>
                      {t('invoices.price')}
                    </TableCell>
                    {sortedSessions.some(s => s.notes) && (
                      <TableCell component="th" sx={pageLayoutSx.invoiceDetailTh}>
                        {t('common.notes')}
                      </TableCell>
                    )}
                  </TableRow>
                </TableHead>
                <TableBody>
                  {sortedSessions.map((session, idx) => {
                    const sessionDate = new Date(session.date);
                    const isClickable = !!session.id;
                    return (
                      <TableRow
                        key={session.id ?? `session-${idx}`}
                        hover
                        sx={[
                          pageLayoutSx.invoiceDetailTbodyRow,
                          isClickable ? { cursor: 'pointer' } : {},
                        ]}
                        onClick={() => isClickable && handleSessionClick(session)}
                        onKeyDown={e => {
                          if (isClickable && (e.key === 'Enter' || e.key === ' ')) {
                            e.preventDefault();
                            handleSessionClick(session);
                          }
                        }}
                        role={isClickable ? 'button' : undefined}
                        tabIndex={isClickable ? 0 : undefined}
                      >
                        <TableCell sx={pageLayoutSx.invoiceDetailTd}>
                          {sessionDate.toLocaleDateString('fr-FR', {
                            day: '2-digit',
                            month: '2-digit',
                            year: 'numeric',
                          })}
                        </TableCell>
                        <TableCell sx={pageLayoutSx.invoiceDetailTd}>
                          {session.duration} {t('invoices.min')}
                        </TableCell>
                        <TableCell sx={pageLayoutSx.invoiceDetailTd}>
                          {session.price.toFixed(2)} €
                        </TableCell>
                        {sortedSessions.some(s => s.notes) && (
                          <TableCell sx={pageLayoutSx.invoiceDetailTd}>
                            {session.notes || '-'}
                          </TableCell>
                        )}
                      </TableRow>
                    );
                  })}
                </TableBody>
                <TableFooter sx={pageLayoutSx.invoiceDetailTfoot}>
                  <TableRow>
                    <TableCell sx={pageLayoutSx.invoiceDetailTfootTd}>
                      <strong>{t('invoices.total')}</strong>
                    </TableCell>
                    <TableCell sx={pageLayoutSx.invoiceDetailTfootTd}>
                      <strong>
                        {invoice.totalDuration} {t('invoices.min')}
                      </strong>
                    </TableCell>
                    <TableCell sx={pageLayoutSx.invoiceDetailTfootTd}>
                      <strong>{invoice.totalAmount.toFixed(2)} €</strong>
                    </TableCell>
                    {sortedSessions.some(s => s.notes) && (
                      <TableCell sx={pageLayoutSx.invoiceDetailTfootTd} />
                    )}
                  </TableRow>
                </TableFooter>
              </Table>
            </Box>
          </Box>

          {/* Actions */}
          <Box sx={pageLayoutSx.invoiceDetailActions}>
            <Button
              type="button"
              variant="contained"
              color="primary"
              onClick={() => invoice.id && onResave(invoice.id)}
            >
              {t('invoices.regenerate')}
            </Button>
            {invoice.savedPath && (
              <Button
                type="button"
                variant="outlined"
                color="secondary"
                onClick={handleOpenEmailModal}
              >
                ✉️ {t('email.sendByEmail')}
              </Button>
            )}
            <Button
              type="button"
              variant="contained"
              color="error"
              onClick={() => {
                if (invoice.id) {
                  setConfirmDelete(true);
                }
              }}
            >
              {t('common.delete')}
            </Button>
            <Button type="button" variant="outlined" color="secondary" onClick={onClose}>
              {t('common.close')}
            </Button>
          </Box>
        </Box>
      </Box>
      <ConfirmDialog
        isOpen={confirmDelete}
        title={t('invoices.deleteDetailTitle')}
        message={t('invoices.deleteDetailMessage')}
        confirmText={t('common.delete')}
        cancelText={t('common.cancel')}
        variant="danger"
        onConfirm={() => {
          if (invoice?.id) {
            onDelete(invoice.id);
          }
          setConfirmDelete(false);
        }}
        onCancel={() => setConfirmDelete(false)}
      />
      <EmailComposeModal
        isOpen={showEmailModal}
        onClose={() => setShowEmailModal(false)}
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
      <EditAppointmentModal
        appointment={viewingAppointment}
        isOpen={viewingAppointment !== null}
        onClose={() => setViewingAppointment(null)}
        onSave={async () => {
          /* No refresh needed - invoice stores snapshot of sessions */
        }}
        onViewPatient={onViewPatient}
      />
    </Box>
  );
};

export default InvoiceDetailModal;
