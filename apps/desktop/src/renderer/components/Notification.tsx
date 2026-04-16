import CloseIcon from '@mui/icons-material/Close';
import Alert from '@mui/material/Alert';
import IconButton from '@mui/material/IconButton';
import Stack from '@mui/material/Stack';
import React, { useEffect } from 'react';
import { useTranslation } from 'react-i18next';

import { showItemInFolder } from '@/application-client/shell-client';

export type NotificationType = 'success' | 'error' | 'info';

export interface Notification {
  id: string;
  message: string;
  type: NotificationType;
  filePath?: string;
}

interface NotificationProps {
  notification: Notification;
  onClose: (id: string) => void;
}

const NotificationItem: React.FC<NotificationProps> = ({ notification, onClose }) => {
  const { t } = useTranslation();
  useEffect(() => {
    const timer = setTimeout(() => {
      onClose(notification.id);
    }, 6000);
    return () => clearTimeout(timer);
  }, [notification.id, onClose]);

  const handleClick = async () => {
    if (notification.filePath) {
      try {
        await showItemInFolder(notification.filePath);
      } catch (error) {
        console.error('Failed to open folder:', error);
      }
    }
  };

  const severity =
    notification.type === 'success' ? 'success' : notification.type === 'error' ? 'error' : 'info';

  return (
    <Alert
      severity={severity}
      variant="filled"
      elevation={2}
      onClick={notification.filePath ? handleClick : undefined}
      sx={{
        cursor: notification.filePath ? 'pointer' : 'default',
        maxWidth: 420,
        alignItems: 'flex-start',
        '& .MuiAlert-message': { flex: 1, py: 0.25 },
      }}
      action={
        <IconButton
          size="small"
          aria-label={t('common.close')}
          color="inherit"
          onClick={e => {
            e.stopPropagation();
            onClose(notification.id);
          }}
        >
          <CloseIcon fontSize="small" />
        </IconButton>
      }
    >
      {notification.message}
    </Alert>
  );
};

interface NotificationContainerProps {
  notifications: Notification[];
  onClose: (id: string) => void;
}

export const NotificationContainer: React.FC<NotificationContainerProps> = ({
  notifications,
  onClose,
}) => {
  if (notifications.length === 0) {
    return null;
  }

  return (
    <Stack
      spacing={1}
      sx={{
        position: 'fixed',
        top: 16,
        right: 16,
        zIndex: 10000,
        maxWidth: 'min(420px, calc(100vw - 32px))',
        pointerEvents: 'auto',
      }}
    >
      {notifications.map(notification => (
        <NotificationItem key={notification.id} notification={notification} onClose={onClose} />
      ))}
    </Stack>
  );
};
