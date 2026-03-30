import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import React, { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';

import { layoutSx } from '@/lib/layout-sx';

import { PaymentMethod } from '../../shared/types';

import { Modal, DatePicker, FormSelect } from './shared';

interface PaymentSelectionModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: (method: PaymentMethod, paidAt: string) => void;
  defaultMethod?: PaymentMethod;
  defaultDate?: string; // YYYY-MM-DD format
}

const PaymentSelectionModal: React.FC<PaymentSelectionModalProps> = ({
  isOpen,
  onClose,
  onConfirm,
  defaultMethod,
  defaultDate,
}) => {
  const { t } = useTranslation();
  const [paymentMethod, setPaymentMethod] = useState<string>('');
  const [paidAt, setPaidAt] = useState<string>(
    defaultDate || new Date().toISOString().split('T')[0]
  );

  useEffect(() => {
    if (isOpen) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- intentional: sync form with props when modal opens
      setPaymentMethod(defaultMethod || '');
      setPaidAt(defaultDate || new Date().toISOString().split('T')[0]);
    }
  }, [isOpen, defaultMethod, defaultDate]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (paymentMethod && paymentMethod !== '') {
      onConfirm(paymentMethod as PaymentMethod, paidAt);
      onClose();
    }
  };

  const paymentMethodOptions = [
    { value: PaymentMethod.CASH, label: t('invoices.paymentMethods.cash') },
    { value: PaymentMethod.CREDIT_CARD, label: t('invoices.paymentMethods.credit_card') },
    { value: PaymentMethod.CHECK, label: t('invoices.paymentMethods.check') },
    { value: PaymentMethod.BANK_TRANSFER, label: t('invoices.paymentMethods.bank_transfer') },
    { value: PaymentMethod.OTHER, label: t('invoices.paymentMethods.other') },
  ];

  const footer = (
    <>
      <Button type="button" variant="outlined" color="secondary" onClick={onClose}>
        {t('common.cancel')}
      </Button>
      <Button
        type="submit"
        form="payment-selection-form"
        variant="contained"
        color="primary"
        disabled={!paymentMethod}
      >
        {t('common.confirm')}
      </Button>
    </>
  );

  return (
    <Modal isOpen={isOpen} onClose={onClose} title={t('invoices.markAsPaid')} footer={footer}>
      <Box
        component="form"
        id="payment-selection-form"
        onSubmit={handleSubmit}
        sx={layoutSx.modalInlineForm}
      >
        <FormSelect
          name="paymentMethod"
          id="payment-method-select"
          label={t('invoices.paymentMethod')}
          required
          value={paymentMethod}
          onChange={e => {
            const value = e.target.value;
            setPaymentMethod(value);
          }}
          options={paymentMethodOptions}
          placeholder={t('invoices.selectPaymentMethod')}
        />
        <DatePicker
          id="payment-date"
          name="paidAt"
          label={t('invoices.paymentDate')}
          required
          value={paidAt}
          onChange={e => setPaidAt(e.target.value)}
        />
      </Box>
    </Modal>
  );
};

export default PaymentSelectionModal;
