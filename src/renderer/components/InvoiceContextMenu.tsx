import React, { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';

import { CONTEXT_MENU, CONTEXT_MENU_ITEM, CONTEXT_MENU_SECTION_HEADER } from '@/lib/layout-classes';
import { cn } from '@/lib/utils';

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
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        onClose();
      }
    };

    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };

    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
      document.addEventListener('keydown', handleEscape);
    }

    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [isOpen, onClose]);

  if (!isOpen) {
    return null;
  }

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
    <div
      ref={menuRef}
      className={cn(CONTEXT_MENU, 'z-[2000]')}
      style={{
        position: 'fixed',
        left: `${x}px`,
        top: `${y}px`,
      }}
    >
      {!isPaid ? (
        <>
          <div className={CONTEXT_MENU_SECTION_HEADER}>{t('invoices.markAsPaid')}</div>
          <button
            className={CONTEXT_MENU_ITEM}
            onClick={() => handlePaymentMethodClick(PaymentMethod.CASH)}
          >
            💵 {paymentMethodLabels[PaymentMethod.CASH]}
          </button>
          <button
            className={CONTEXT_MENU_ITEM}
            onClick={() => handlePaymentMethodClick(PaymentMethod.CREDIT_CARD)}
          >
            💳 {paymentMethodLabels[PaymentMethod.CREDIT_CARD]}
          </button>
          <button
            className={CONTEXT_MENU_ITEM}
            onClick={() => handlePaymentMethodClick(PaymentMethod.CHECK)}
          >
            📝 {paymentMethodLabels[PaymentMethod.CHECK]}
          </button>
          <button
            className={CONTEXT_MENU_ITEM}
            onClick={() => handlePaymentMethodClick(PaymentMethod.BANK_TRANSFER)}
          >
            🏦 {paymentMethodLabels[PaymentMethod.BANK_TRANSFER]}
          </button>
          <button
            className={CONTEXT_MENU_ITEM}
            onClick={() => handlePaymentMethodClick(PaymentMethod.OTHER)}
          >
            ➕ {paymentMethodLabels[PaymentMethod.OTHER]}
          </button>
        </>
      ) : (
        <button
          className={CONTEXT_MENU_ITEM}
          onClick={() => {
            onMarkAsUnpaid();
            onClose();
          }}
        >
          ↶ {t('invoices.markAsUnpaid')}
        </button>
      )}
    </div>
  );
};

export default InvoiceContextMenu;
