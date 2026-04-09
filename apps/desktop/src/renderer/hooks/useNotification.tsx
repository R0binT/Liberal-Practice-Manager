import { useState, useCallback } from 'react';

import type { Notification, NotificationType } from '../components/Notification';

let notificationIdCounter = 0;

export const useNotification = () => {
  const [notifications, setNotifications] = useState<Notification[]>([]);

  const showNotification = useCallback(
    (message: string, type: NotificationType = 'success', filePath?: string) => {
      const id = `notification-${++notificationIdCounter}`;
      const notification: Notification = { id, message, type, filePath };

      setNotifications(prev => [...prev, notification]);

      return id;
    },
    []
  );

  const removeNotification = useCallback((id: string) => {
    setNotifications(prev => prev.filter(n => n.id !== id));
  }, []);

  const showSuccess = useCallback(
    (message: string, filePath?: string) => {
      return showNotification(message, 'success', filePath);
    },
    [showNotification]
  );

  const showError = useCallback(
    (message: string) => {
      return showNotification(message, 'error');
    },
    [showNotification]
  );

  const showInfo = useCallback(
    (message: string) => {
      return showNotification(message, 'info');
    },
    [showNotification]
  );

  return {
    notifications,
    showNotification,
    showSuccess,
    showError,
    showInfo,
    removeNotification,
  };
};
