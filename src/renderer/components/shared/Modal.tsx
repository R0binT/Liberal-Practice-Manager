import React, { useEffect, useId } from 'react';
import { useTranslation } from 'react-i18next';

import { Button as UiButton } from '@/components/ui/button';
import {
  MODAL_BODY,
  MODAL_CLOSE_BUTTON,
  MODAL_CONTENT,
  MODAL_FOOTER,
  MODAL_HEADER,
} from '@/lib/layout-classes';
import { cn } from '@/lib/utils';

interface ModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
  maxWidth?: string;
  className?: string;
}

const Modal: React.FC<ModalProps> = ({
  isOpen,
  onClose,
  title,
  children,
  footer,
  maxWidth = '900px',
  className = '',
}) => {
  const { t } = useTranslation();
  const titleId = useId();

  useEffect(() => {
    if (isOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => {
      document.body.style.overflow = '';
    };
  }, [isOpen]);

  if (!isOpen) {
    return null;
  }

  return (
    <div
      data-modal-backdrop
      className={cn(
        'fixed inset-0 z-[var(--z-modal-backdrop)]',
        'flex items-center justify-center',
        'bg-[var(--modal-backdrop-bg)] p-[var(--spacing-xl)]',
        'backdrop-blur-[var(--modal-backdrop-blur)]'
      )}
      role="presentation"
      onClick={onClose}
    >
      <div
        className={cn(MODAL_CONTENT, className)}
        style={{ maxWidth }}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onClick={e => e.stopPropagation()}
      >
        <div className={MODAL_HEADER}>
          <h2 id={titleId}>{title}</h2>
          <UiButton
            type="button"
            variant="ghost"
            size="icon"
            className={MODAL_CLOSE_BUTTON}
            onClick={onClose}
            aria-label={t('common.close')}
          >
            ×
          </UiButton>
        </div>
        <div className={MODAL_BODY}>{children}</div>
        {footer !== undefined ? <div className={MODAL_FOOTER}>{footer}</div> : null}
      </div>
    </div>
  );
};

export default Modal;
