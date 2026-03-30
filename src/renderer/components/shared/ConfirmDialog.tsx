import React from 'react';
import { useTranslation } from 'react-i18next';

import { Button } from './Button';
import Modal from './Modal';

interface ConfirmDialogProps {
  isOpen: boolean;
  title: string;
  message: string;
  confirmText?: string;
  cancelText?: string;
  onConfirm: () => void;
  onCancel: () => void;
  variant?: 'danger' | 'warning' | 'info';
}

export const ConfirmDialog: React.FC<ConfirmDialogProps> = ({
  isOpen,
  title,
  message,
  confirmText,
  cancelText,
  onConfirm,
  onCancel,
  variant = 'info',
}) => {
  const { t } = useTranslation();
  const footer = (
    <>
      <Button type="button" variant="secondary" onClick={onCancel}>
        {cancelText ?? t('common.cancel')}
      </Button>
      <Button
        type="button"
        variant={variant === 'danger' ? 'danger' : 'primary'}
        onClick={onConfirm}
      >
        {confirmText ?? t('common.confirm')}
      </Button>
    </>
  );

  return (
    <Modal isOpen={isOpen} onClose={onCancel} title={title} footer={footer}>
      <p className="m-0 leading-relaxed text-foreground">{message}</p>
    </Modal>
  );
};
