import ListSubheader from '@mui/material/ListSubheader';
import Menu from '@mui/material/Menu';
import MenuItem from '@mui/material/MenuItem';
import React from 'react';
import { useTranslation } from 'react-i18next';

import { PaymentMethod } from '../../shared/types';

interface InvoiceContextMenuProps {
  x: number;
  y: number;
  isOpen: boolean;
  isPaid: boolean;
  currentPaymentMethod?: PaymentMethod;
  onClose: () => void;
  onMarkAsPaid: (method: PaymentMethod) => void;
  onMarkAsUnpaid: () => void;
}

const InvoiceContextMenu: React.FC<InvoiceContextMenuProps> = ({
  x,
  y,
  isOpen,
  isPaid,
  currentPaymentMethod: _currentPaymentMethod,
  onClose,
  onMarkAsPaid,
  onMarkAsUnpaid,
}) => {
  const { t } = useTranslation();

  const paymentMethodLabels: Record<PaymentMethod, string> = {
    [PaymentMethod.CASH]: t('invoices.paymentMethods.cash'),
    [PaymentMethod.CREDIT_CARD]: t('invoices.paymentMethods.credit_card'),
    [PaymentMethod.CHECK]: t('invoices.paymentMethods.check'),
    [PaymentMethod.BANK_TRANSFER]: t('invoices.paymentMethods.bank_transfer'),
    [PaymentMethod.OTHER]: t('invoices.paymentMethods.other'),
  };

  const handlePaymentMethodClick = (method: PaymentMethod) => {
    onMarkAsPaid(method);
    onClose();
  };

  return (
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
      {!isPaid ? (
        <>
          <ListSubheader sx={{ lineHeight: 1.5 }}>{t('invoices.markAsPaid')}</ListSubheader>
          <MenuItem onClick={() => handlePaymentMethodClick(PaymentMethod.CASH)}>
            💵 {paymentMethodLabels[PaymentMethod.CASH]}
          </MenuItem>
          <MenuItem onClick={() => handlePaymentMethodClick(PaymentMethod.CREDIT_CARD)}>
            💳 {paymentMethodLabels[PaymentMethod.CREDIT_CARD]}
          </MenuItem>
          <MenuItem onClick={() => handlePaymentMethodClick(PaymentMethod.CHECK)}>
            📝 {paymentMethodLabels[PaymentMethod.CHECK]}
          </MenuItem>
          <MenuItem onClick={() => handlePaymentMethodClick(PaymentMethod.BANK_TRANSFER)}>
            🏦 {paymentMethodLabels[PaymentMethod.BANK_TRANSFER]}
          </MenuItem>
          <MenuItem onClick={() => handlePaymentMethodClick(PaymentMethod.OTHER)}>
            ➕ {paymentMethodLabels[PaymentMethod.OTHER]}
          </MenuItem>
        </>
      ) : (
        <MenuItem
          onClick={() => {
            onMarkAsUnpaid();
            onClose();
          }}
        >
          ↶ {t('invoices.markAsUnpaid')}
        </MenuItem>
      )}
    </Menu>
  );
};

export default InvoiceContextMenu;
