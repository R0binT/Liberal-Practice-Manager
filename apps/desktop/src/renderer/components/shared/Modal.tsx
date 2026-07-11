import CloseIcon from '@mui/icons-material/Close';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import IconButton from '@mui/material/IconButton';
import Typography from '@mui/material/Typography';
import React, { useId } from 'react';
import { useTranslation } from 'react-i18next';

import { layoutSx } from '@/lib/layout-sx';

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
      // Third-party poppers (react-datepicker) render in a portal outside the
      // dialog DOM; enforcing focus would steal focus away from them.
      disableEnforceFocus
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
          sx: {
            ...layoutSx.modalContentPaper,
            maxWidth: `min(${maxWidth}, calc(100vw - 2 * var(--spacing-xl)))`,
            width: '100%',
            // Never taller than the viewport minus the dialog margins,
            // so header/footer stay reachable on small window heights.
            maxHeight: 'min(95vh, calc(100vh - 2 * var(--spacing-xl)))',
            display: 'flex',
            flexDirection: 'column',
            margin: 'var(--spacing-xl)',
            bgcolor: 'background.paper',
          },
          className,
        },
      }}
    >
      <DialogTitle component="div" sx={{ ...layoutSx.modalHeader, m: 0 }}>
        <Typography
          id={titleId}
          component="h2"
          variant="h6"
          sx={{ m: 0, flex: 1, fontSize: 'var(--font-size-2xl)', fontWeight: 600 }}
        >
          {title}
        </Typography>
        <IconButton
          type="button"
          onClick={onClose}
          aria-label={t('common.close')}
          size="small"
          sx={{
            color: 'text.secondary',
            flexShrink: 0,
            '&:hover': { bgcolor: 'action.hover' },
          }}
        >
          <CloseIcon fontSize="small" />
        </IconButton>
      </DialogTitle>
      <DialogContent sx={{ ...layoutSx.modalBody, flex: '1 1 auto', minHeight: 0 }}>
        {children}
      </DialogContent>
      {footer !== undefined ? (
        <DialogActions sx={layoutSx.modalFooter}>{footer}</DialogActions>
      ) : null}
    </Dialog>
  );
};

export default Modal;
