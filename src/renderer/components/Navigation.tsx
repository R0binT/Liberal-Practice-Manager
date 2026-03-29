import React, { useMemo } from 'react';
import { useTranslation } from 'react-i18next';

import { ViewName } from '../../shared/types';

interface NavigationProps {
  currentView: ViewName;
  onNavigate: (view: ViewName) => void;
}

interface NavGroup {
  label: string;
  views: ViewName[];
}

const Navigation: React.FC<NavigationProps> = ({ currentView, onNavigate }) => {
  const { t } = useTranslation();

  const navGroups: NavGroup[] = useMemo(
    () => [
      {
        label: t('navigation.group.patients'),
        views: [ViewName.PATIENTS, ViewName.APPOINTMENTS],
      },
      {
        label: t('navigation.group.invoices'),
        views: [ViewName.BILLING, ViewName.INVOICE_HISTORY, ViewName.MONTHLY_REVENUE],
      },
      {
        label: t('navigation.group.quotes'),
        views: [ViewName.QUOTES, ViewName.QUOTES_HISTORY],
      },
      {
        label: t('navigation.group.settings'),
        views: [ViewName.PRACTITIONER, ViewName.EMAIL_CONFIG, ViewName.SETTINGS],
      },
      {
        label: t('navigation.group.gdpr'),
        views: [ViewName.GDPR],
      },
    ],
    [t]
  );

  // Check if any view in a group is active
  const isGroupActive = (group: NavGroup): boolean => {
    return group.views.includes(currentView);
  };

  const getViewLabel = (view: ViewName): string => {
    switch (view) {
      case ViewName.PATIENTS:
        return t('navigation.patients');
      case ViewName.APPOINTMENTS:
        return t('navigation.appointments');
      case ViewName.BILLING:
        return t('navigation.billing');
      case ViewName.INVOICE_HISTORY:
        return t('navigation.invoiceHistory');
      case ViewName.MONTHLY_REVENUE:
        return t('navigation.monthlyRevenue');
      case ViewName.QUOTES:
        return t('navigation.quotes');
      case ViewName.QUOTES_HISTORY:
        return t('navigation.quotesHistory');
      case ViewName.PRACTITIONER:
        return t('navigation.profile');
      case ViewName.EMAIL_CONFIG:
        return t('navigation.emailConfig', { defaultValue: 'Email Configuration' });
      case ViewName.SETTINGS:
        return t('navigation.settings');
      case ViewName.GDPR:
        return t('navigation.gdpr');
      default:
        return '';
    }
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>, view: ViewName) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      onNavigate(view);
    }
  };

  return (
    <nav className="sidebar-nav" role="navigation" aria-label={t('navigation.ariaLabel')}>
      {navGroups.map((group, groupIndex) => {
        const isActive = isGroupActive(group);
        const groupId = `nav-group-${groupIndex}`;

        return (
          <div key={group.label} className="sidebar-nav-group">
            <div
              className={`sidebar-nav-header ${isActive ? 'active' : ''}`}
              role="group"
              aria-labelledby={groupId}
            >
              <span id={groupId} className="sidebar-nav-label">
                {group.label}
              </span>
            </div>
            <ul className="sidebar-nav-items" role="list">
              {group.views.map(view => {
                const isItemActive = currentView === view;
                return (
                  <li key={view} role="none">
                    <button
                      className={`sidebar-nav-item ${isItemActive ? 'active' : ''}`}
                      onClick={() => onNavigate(view)}
                      onKeyDown={e => handleKeyDown(e, view)}
                      aria-current={isItemActive ? 'page' : undefined}
                      aria-label={getViewLabel(view)}
                    >
                      {getViewLabel(view)}
                    </button>
                  </li>
                );
              })}
            </ul>
            {groupIndex < navGroups.length - 1 && (
              <div className="sidebar-nav-divider" role="separator" aria-orientation="horizontal" />
            )}
          </div>
        );
      })}
    </nav>
  );
};

export default Navigation;
