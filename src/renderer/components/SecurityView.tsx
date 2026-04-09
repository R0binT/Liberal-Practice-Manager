import React from 'react';

import SettingsView from './SettingsView';

interface SecurityViewProps {
  onRefreshPatients?: () => void;
}

const SecurityView: React.FC<SecurityViewProps> = ({ onRefreshPatients }) => {
  return <SettingsView onRefreshPatients={onRefreshPatients} mode="security" />;
};

export default SecurityView;
