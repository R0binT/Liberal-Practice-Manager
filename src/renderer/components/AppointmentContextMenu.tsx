import React, { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { CONTEXT_MENU, CONTEXT_MENU_HEADER, CONTEXT_MENU_ITEM } from '@/lib/layout-classes';
import { cn } from '@/lib/utils';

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
  const menuRef = useRef<HTMLDivElement>(null);
  const [showPaymentModal, setShowPaymentModal] = useState(false);
  const [selectedMethod, setSelectedMethod] = useState<PaymentMethod | undefined>(undefined);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      // Ignore right-clicks (button 2)
      if (event.button === 2) {
        return;
      }

      // Don't close if clicking on the modal
      const target = event.target as Node;
      if (menuRef.current && !menuRef.current.contains(target)) {
        // Check if click is on the payment modal
        const modal = document.querySelector('[data-modal-backdrop]');
        if (!modal || !modal.contains(target)) {
          onClose();
        }
      }
    };

    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };

    if (isOpen) {
      // Use click instead of mousedown to avoid immediate closure on right-click
      document.addEventListener('click', handleClickOutside);
      document.addEventListener('keydown', handleEscape);

      return () => {
        document.removeEventListener('click', handleClickOutside);
        document.removeEventListener('keydown', handleEscape);
      };
    }
  }, [isOpen, onClose]);

  if (!isOpen) {
    return null;
  }

  const handleMarkPaidClick = (method: PaymentMethod) => {
    setSelectedMethod(method);
    setShowPaymentModal(true);
    onClose(); // Close context menu
  };

  const handlePaymentConfirm = (method: PaymentMethod, paidAt: string) => {
    onPaymentStatusChange(appointmentId, PaymentStatus.PAID, method, paidAt);
    setShowPaymentModal(false);
    setSelectedMethod(undefined);
  };

  const handleMarkUnpaid = (e: React.MouseEvent) => {
    e.stopPropagation(); // Prevent event from bubbling
    onPaymentStatusChange(appointmentId, PaymentStatus.UNPAID);
    onClose();
  };

  return (
    <>
      <div
        ref={menuRef}
        className={cn(CONTEXT_MENU, 'z-[2000]')}
        style={{
          position: 'fixed',
          left: `${x}px`,
          top: `${y}px`,
        }}
        onMouseDown={e => e.stopPropagation()}
        onClick={e => e.stopPropagation()}
      >
        {isPaid ? (
          <button
            className={CONTEXT_MENU_ITEM}
            onClick={handleMarkUnpaid}
            onMouseDown={e => e.stopPropagation()}
          >
            ❌ {t('invoices.markAsUnpaid')}
          </button>
        ) : (
          <>
            <div className={CONTEXT_MENU_HEADER}>{t('invoices.markAsPaid')}:</div>
            <button
              className={CONTEXT_MENU_ITEM}
              onClick={e => {
                e.stopPropagation();
                handleMarkPaidClick(PaymentMethod.CASH);
              }}
              onMouseDown={e => e.stopPropagation()}
            >
              💰 {t('invoices.paymentMethods.cash')}
            </button>
            <button
              className={CONTEXT_MENU_ITEM}
              onClick={e => {
                e.stopPropagation();
                handleMarkPaidClick(PaymentMethod.CREDIT_CARD);
              }}
              onMouseDown={e => e.stopPropagation()}
            >
              💳 {t('invoices.paymentMethods.credit_card')}
            </button>
            <button
              className={CONTEXT_MENU_ITEM}
              onClick={e => {
                e.stopPropagation();
                handleMarkPaidClick(PaymentMethod.CHECK);
              }}
              onMouseDown={e => e.stopPropagation()}
            >
              ✍️ {t('invoices.paymentMethods.check')}
            </button>
            <button
              className={CONTEXT_MENU_ITEM}
              onClick={e => {
                e.stopPropagation();
                handleMarkPaidClick(PaymentMethod.BANK_TRANSFER);
              }}
              onMouseDown={e => e.stopPropagation()}
            >
              🏦 {t('invoices.paymentMethods.bank_transfer')}
            </button>
            <button
              className={CONTEXT_MENU_ITEM}
              onClick={e => {
                e.stopPropagation();
                handleMarkPaidClick(PaymentMethod.OTHER);
              }}
              onMouseDown={e => e.stopPropagation()}
            >
              📄 {t('invoices.paymentMethods.other')}
            </button>
          </>
        )}
      </div>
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
