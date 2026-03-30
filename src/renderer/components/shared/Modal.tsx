import CloseIcon from '@mui/icons-material/Close';
import Dialog from '@mui/material/Dialog';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import IconButton from '@mui/material/IconButton';
import React, { useId } from 'react';
import { useTranslation } from 'react-i18next';

import { MODAL_BODY, MODAL_CONTENT, MODAL_FOOTER, MODAL_HEADER } from '@/lib/layout-classes';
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

  return (
    <Dialog
      open={isOpen}
      onClose={onClose}
      scroll="paper"
      maxWidth={false}
      fullWidth
      aria-labelledby={titleId}
      slotProps={{
        backdrop: {
          sx: {
            backgroundColor: 'var(--modal-backdrop-bg)',
            backdropFilter: 'blur(var(--modal-backdrop-blur))',
          },
          // Used by AppointmentContextMenu to ignore clicks on modal surfaces
          ...({ 'data-modal-backdrop': '' } as Record<string, string>),
        },
        paper: {
          className: cn(MODAL_CONTENT, className),
          sx: {
            maxWidth,
            width: '100%',
            maxHeight: '95vh',
            display: 'flex',
            flexDirection: 'column',
            margin: 'var(--spacing-xl)',
            bgcolor: 'background.paper',
          },
        },
      }}
    >
      <DialogTitle component="div" className={MODAL_HEADER} sx={{ m: 0, p: 0 }}>
        <h2 id={titleId} className="m-0">
          {title}
        </h2>
        <IconButton
          type="button"
          onClick={onClose}
          aria-label={t('common.close')}
          size="small"
          sx={{
            color: 'text.secondary',
            '&:hover': { bgcolor: 'action.hover' },
          }}
        >
          <CloseIcon fontSize="small" />
        </IconButton>
      </DialogTitle>
      <DialogContent className={MODAL_BODY} sx={{ flex: '1 1 auto', minHeight: 0, p: 0 }}>
        {children}
      </DialogContent>
      {footer !== undefined ? <div className={MODAL_FOOTER}>{footer}</div> : null}
    </Dialog>
  );
};

export default Modal;
