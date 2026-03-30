import React, { useMemo } from 'react';
import { useTranslation } from 'react-i18next';

import { cn } from '@/lib/utils';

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

  const handleNavigationKeyDown = (
    event: React.KeyboardEvent<HTMLButtonElement>,
    view: ViewName
  ): void => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      onNavigate(view);
    }
  };

  const itemBaseClassName =
    'relative w-full rounded-sm px-6 py-3 text-left text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/50';

  const itemInactiveClassName = cn(
    'bg-white/3 text-white/90',
    'hover:bg-white/8 hover:text-white hover:translate-x-[2px]'
  );

  const itemActiveClassName =
    'bg-white/15 text-white font-medium shadow-[0_2px_4px_rgba(0,0,0,0.1)] select-none';

  return (
    <nav
      className="flex min-h-0 flex-1 flex-col gap-1 overflow-x-hidden overflow-y-auto py-4 pb-6"
      role="navigation"
      aria-label={t('navigation.ariaLabel')}
    >
      {navGroups.map((group, groupIndex) => {
        const isActive = isGroupActive(group);
        const groupId = `nav-group-${groupIndex}`;

        return (
          <div key={group.label} className="mb-1 flex flex-col">
            <div
              className={cn(
                'mb-1 flex w-full select-none items-center gap-2 rounded-sm px-4 pb-2 pt-4',
                'text-left text-sm font-semibold uppercase tracking-[0.08em] leading-tight',
                'pointer-events-none transition-colors',
                isActive ? 'bg-black/25 text-white' : 'bg-black/20 text-white/85'
              )}
              role="group"
              aria-labelledby={groupId}
            >
              <span id={groupId} className="flex-1">
                {group.label}
              </span>
            </div>
            <ul className="m-0 list-none rounded-sm bg-transparent py-1" role="list">
              {group.views.map(view => {
                const isItemActive = currentView === view;
                const viewLabel = getViewLabel(view);

                return (
                  <li key={view} role="none" className="m-0 p-0">
                    <button
                      type="button"
                      className={cn(
                        itemBaseClassName,
                        isItemActive ? itemActiveClassName : itemInactiveClassName
                      )}
                      onClick={() => onNavigate(view)}
                      onKeyDown={e => handleNavigationKeyDown(e, view)}
                      aria-current={isItemActive ? 'page' : undefined}
                      aria-label={viewLabel}
                    >
                      <span
                        aria-hidden="true"
                        className={cn(
                          'absolute left-0 top-0 bottom-0 w-[3px] rounded-r-sm transition-colors',
                          isItemActive
                            ? 'bg-white shadow-[0_0_8px_rgba(255,255,255,0.3)]'
                            : 'bg-transparent'
                        )}
                      />
                      {viewLabel}
                    </button>
                  </li>
                );
              })}
            </ul>
            {groupIndex < navGroups.length - 1 && (
              <div
                className="mx-4 my-4 h-px border-none bg-white/8"
                role="separator"
                aria-orientation="horizontal"
              />
            )}
          </div>
        );
      })}
    </nav>
  );
};

export default Navigation;
