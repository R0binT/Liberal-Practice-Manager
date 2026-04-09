import React from 'react';

import SettingsView from './SettingsView';

interface BackupRestoreViewProps {
  onRefreshPatients?: () => void;
}

const BackupRestoreView: React.FC<BackupRestoreViewProps> = ({ onRefreshPatients }) => {
  return <SettingsView onRefreshPatients={onRefreshPatients} mode="backup" />;
};

export default BackupRestoreView;
