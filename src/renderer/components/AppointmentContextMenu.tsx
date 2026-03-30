import ListSubheader from '@mui/material/ListSubheader';
import Menu from '@mui/material/Menu';
import MenuItem from '@mui/material/MenuItem';
import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { PaymentMethod, PaymentStatus } from '../../shared/types';

import PaymentSelectionModal from './PaymentSelectionModal';

interface AppointmentContextMenuProps {
  x: number;
  y: number;
  isOpen: boolean;
  onClose: () => void;
  appointmentId: number;
  isPaid: boolean;
  onPaymentStatusChange: (
    appointmentId: number,
    status: PaymentStatus,
    method?: PaymentMethod,
    paidAt?: string
  ) => void;
}

const AppointmentContextMenu: React.FC<AppointmentContextMenuProps> = ({
  x,
  y,
  isOpen,
  onClose,
  appointmentId,
  isPaid,
  onPaymentStatusChange,
}) => {
  const { t } = useTranslation();
  const [showPaymentModal, setShowPaymentModal] = useState(false);
  const [selectedMethod, setSelectedMethod] = useState<PaymentMethod | undefined>(undefined);

  const handleMarkPaidClick = (method: PaymentMethod) => {
    setSelectedMethod(method);
    setShowPaymentModal(true);
    onClose();
  };

  const handlePaymentConfirm = (method: PaymentMethod, paidAt: string) => {
    onPaymentStatusChange(appointmentId, PaymentStatus.PAID, method, paidAt);
    setShowPaymentModal(false);
    setSelectedMethod(undefined);
  };

  const handleMarkUnpaid = (e: React.MouseEvent) => {
    e.stopPropagation();
    onPaymentStatusChange(appointmentId, PaymentStatus.UNPAID);
    onClose();
  };

  return (
    <>
      <Menu
        open={isOpen}
        onClose={onClose}
        anchorReference="anchorPosition"
        anchorPosition={{ top: y, left: x }}
        slotProps={{
          backdrop: {
            sx: { backgroundColor: 'transparent' },
          },
        }}
      >
        {isPaid ? (
          <MenuItem onClick={handleMarkUnpaid}>❌ {t('invoices.markAsUnpaid')}</MenuItem>
        ) : (
          <>
            <ListSubheader sx={{ lineHeight: 1.5 }}>{t('invoices.markAsPaid')}:</ListSubheader>
            <MenuItem
              onClick={e => {
                e.stopPropagation();
                handleMarkPaidClick(PaymentMethod.CASH);
              }}
            >
              💰 {t('invoices.paymentMethods.cash')}
            </MenuItem>
            <MenuItem
              onClick={e => {
                e.stopPropagation();
                handleMarkPaidClick(PaymentMethod.CREDIT_CARD);
              }}
            >
              💳 {t('invoices.paymentMethods.credit_card')}
            </MenuItem>
            <MenuItem
              onClick={e => {
                e.stopPropagation();
                handleMarkPaidClick(PaymentMethod.CHECK);
              }}
            >
              ✍️ {t('invoices.paymentMethods.check')}
            </MenuItem>
            <MenuItem
              onClick={e => {
                e.stopPropagation();
                handleMarkPaidClick(PaymentMethod.BANK_TRANSFER);
              }}
            >
              🏦 {t('invoices.paymentMethods.bank_transfer')}
            </MenuItem>
            <MenuItem
              onClick={e => {
                e.stopPropagation();
                handleMarkPaidClick(PaymentMethod.OTHER);
              }}
            >
              📄 {t('invoices.paymentMethods.other')}
            </MenuItem>
          </>
        )}
      </Menu>
      <PaymentSelectionModal
        isOpen={showPaymentModal}
        onClose={() => {
          setShowPaymentModal(false);
          setSelectedMethod(undefined);
        }}
        onConfirm={handlePaymentConfirm}
        defaultMethod={selectedMethod}
      />
    </>
  );
};

export default AppointmentContextMenu;
