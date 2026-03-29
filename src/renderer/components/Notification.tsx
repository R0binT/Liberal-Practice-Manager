import React, { useEffect } from 'react';
import { useTranslation } from 'react-i18next';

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

  const getIcon = () => {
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

  return (
    <div
      className={`notification notification-${notification.type} ${notification.filePath ? 'notification-clickable' : ''}`}
      onClick={notification.filePath ? handleClick : undefined}
      style={notification.filePath ? { cursor: 'pointer' } : undefined}
    >
      <span className="notification-icon">{getIcon()}</span>
      <span className="notification-message">{notification.message}</span>
      <button
        className="notification-close"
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
    <div className="notification-container">
      {notifications.map(notification => (
        <NotificationItem key={notification.id} notification={notification} onClose={onClose} />
      ))}
    </div>
  );
};
