import { createContext, useContext } from 'react';

import type { NotificationType } from '../components/Notification';

export interface NotificationContextType {
  showNotification: (message: string, type?: NotificationType, filePath?: string) => string;
  showSuccess: (message: string, filePath?: string) => string;
  showError: (message: string) => string;
  showInfo: (message: string) => string;
}

export const NotificationContext = createContext<NotificationContextType | undefined>(undefined);

export const useNotificationContext = () => {
  const context = useContext(NotificationContext);
  if (!context) {
    throw new Error('useNotificationContext must be used within NotificationContext.Provider');
  }
  return context;
};
