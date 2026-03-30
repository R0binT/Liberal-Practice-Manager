import React, { useEffect } from 'react';
import { useTranslation } from 'react-i18next';

import {
  NOTIFICATION_BASE,
  NOTIFICATION_CLICKABLE,
  NOTIFICATION_CLOSE,
  NOTIFICATION_CONTAINER,
  NOTIFICATION_ERROR,
  NOTIFICATION_ICON,
  NOTIFICATION_ICON_ERROR,
  NOTIFICATION_ICON_INFO,
  NOTIFICATION_ICON_SUCCESS,
  NOTIFICATION_INFO,
  NOTIFICATION_MESSAGE,
  NOTIFICATION_SUCCESS,
} from '@/lib/layout-classes';
import { cn } from '@/lib/utils';

export type NotificationType = 'success' | 'error' | 'info';

export interface Notification {
  id: string;
  message: string;
  type: NotificationType;
  filePath?: string; // Optional file path - if provided, notification becomes clickable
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
    }, 6000); // Auto-close after 6 seconds

    return () => clearTimeout(timer);
  }, [notification.id, onClose]);

  const getIcon = (): string => {
    switch (notification.type) {
      case 'success':
        return '✓';
      case 'error':
        return '✕';
      case 'info':
        return 'ℹ';
      default:
        return '';
    }
  };

  const handleClick = async () => {
    if (notification.filePath) {
      try {
        await window.electronAPI.shell.showItemInFolder(notification.filePath);
      } catch (error) {
        console.error('Failed to open folder:', error);
      }
    }
  };

  const typeSurface =
    notification.type === 'success'
      ? NOTIFICATION_SUCCESS
      : notification.type === 'error'
        ? NOTIFICATION_ERROR
        : NOTIFICATION_INFO;

  const iconTone =
    notification.type === 'success'
      ? NOTIFICATION_ICON_SUCCESS
      : notification.type === 'error'
        ? NOTIFICATION_ICON_ERROR
        : NOTIFICATION_ICON_INFO;

  return (
    <div
      className={cn(
        NOTIFICATION_BASE,
        typeSurface,
        notification.filePath && NOTIFICATION_CLICKABLE
      )}
      onClick={notification.filePath ? handleClick : undefined}
      style={notification.filePath ? { cursor: 'pointer' } : undefined}
    >
      <span className={cn(NOTIFICATION_ICON, iconTone)}>{getIcon()}</span>
      <span className={NOTIFICATION_MESSAGE}>{notification.message}</span>
      <button
        className={NOTIFICATION_CLOSE}
        onClick={e => {
          e.stopPropagation(); // Prevent triggering the notification click
          onClose(notification.id);
        }}
        aria-label={t('common.close')}
      >
        ×
      </button>
    </div>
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
    <div className={NOTIFICATION_CONTAINER}>
      {notifications.map(notification => (
        <NotificationItem key={notification.id} notification={notification} onClose={onClose} />
      ))}
    </div>
  );
};
