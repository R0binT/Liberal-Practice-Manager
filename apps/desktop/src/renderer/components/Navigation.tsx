import Box from '@mui/material/Box';
import Divider from '@mui/material/Divider';
import List from '@mui/material/List';
import ListItemButton from '@mui/material/ListItemButton';
import ListItemText from '@mui/material/ListItemText';
import ListSubheader from '@mui/material/ListSubheader';
import React, { useMemo } from 'react';
import { useTranslation } from 'react-i18next';

import { ViewName } from '../../shared/types/common';

import ProBadge from './shared/ProBadge';

interface NavigationProps {
  currentView: ViewName;
  onNavigate: (view: ViewName) => void;
  canAccessView: (view: ViewName) => boolean;
}

interface NavGroup {
  label: string;
  views: ViewName[];
}

const Navigation: React.FC<NavigationProps> = ({ currentView, onNavigate, canAccessView }) => {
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
        views: [
          ViewName.PRACTITIONER,
          ViewName.EMAIL_CONFIG,
          ViewName.SETTINGS,
          ViewName.SECURITY,
          ViewName.BACKUP_RESTORE,
        ],
      },
      {
        label: t('navigation.group.gdpr'),
        views: [ViewName.GDPR],
      },
    ],
    [t]
  );

  const isGroupActive = (group: NavGroup): boolean => group.views.includes(currentView);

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
      case ViewName.SECURITY:
        return t('navigation.security', { defaultValue: 'Security' });
      case ViewName.BACKUP_RESTORE:
        return t('navigation.backupRestore', { defaultValue: 'Sauvegarde et Restauration' });
      case ViewName.GDPR:
        return t('navigation.gdpr');
      default:
        return '';
    }
  };

  const handleNavigationKeyDown = (
    event: React.KeyboardEvent<HTMLDivElement>,
    view: ViewName
  ): void => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      onNavigate(view);
    }
  };

  return (
    <List
      component="nav"
      aria-label={t('navigation.ariaLabel')}
      sx={{
        flex: 1,
        minHeight: 0,
        overflowY: 'auto',
        overflowX: 'hidden',
        py: 2,
        pb: 3,
        px: 0,
      }}
    >
      {navGroups.map((group, groupIndex) => {
        const isActive = isGroupActive(group);
        const groupId = `nav-group-${groupIndex}`;

        return (
          <React.Fragment key={group.label}>
            <ListSubheader
              id={groupId}
              component="div"
              disableSticky
              sx={{
                mb: 0.5,
                lineHeight: 1.25,
                fontSize: '0.875rem',
                fontWeight: 600,
                textTransform: 'uppercase',
                letterSpacing: '0.08em',
                bgcolor: isActive ? 'rgba(0,0,0,0.25)' : 'rgba(0,0,0,0.2)',
                color: isActive ? 'common.white' : 'rgba(255,255,255,0.85)',
                py: 1,
                px: 2,
                pt: 2,
              }}
            >
              {group.label}
            </ListSubheader>
            <List dense disablePadding sx={{ py: 0.5 }}>
              {group.views.map(view => {
                const isItemActive = currentView === view;
                const viewLabel = getViewLabel(view);
                const hasAccess = canAccessView(view);
                return (
                  <ListItemButton
                    key={view}
                    data-testid={`nav-${view}`}
                    selected={isItemActive}
                    onClick={() => {
                      if (!hasAccess) {
                        return;
                      }
                      onNavigate(view);
                    }}
                    onKeyDown={e => {
                      if (!hasAccess) {
                        return;
                      }
                      handleNavigationKeyDown(e, view);
                    }}
                    aria-current={isItemActive ? 'page' : undefined}
                    aria-disabled={!hasAccess}
                    disabled={!hasAccess}
                    aria-label={viewLabel}
                    sx={{
                      pl: 3,
                      pr: 3,
                      py: 1.5,
                      borderRadius: 0.5,
                      borderLeft: '3px solid',
                      borderColor: isItemActive ? 'common.white' : 'transparent',
                      boxShadow: isItemActive ? 'inset 0 0 0 1px rgba(255,255,255,0.08)' : 'none',
                      color: hasAccess ? 'rgba(255,255,255,0.9)' : 'rgba(255,255,255,0.45)',
                      opacity: hasAccess ? 1 : 0.8,
                      cursor: hasAccess ? 'pointer' : 'not-allowed',
                      transition: 'background-color 0.2s, transform 0.2s',
                      '&.Mui-selected': {
                        bgcolor: 'rgba(255,255,255,0.15)',
                        color: hasAccess ? 'common.white' : 'rgba(255,255,255,0.6)',
                        fontWeight: 600,
                        boxShadow: '0 2px 4px rgba(0,0,0,0.1)',
                        borderLeftColor: hasAccess ? 'common.white' : 'rgba(255,255,255,0.35)',
                        '&:hover': {
                          bgcolor: hasAccess ? 'rgba(255,255,255,0.15)' : 'rgba(255,255,255,0.1)',
                        },
                      },
                      '&:hover': {
                        bgcolor: hasAccess ? 'rgba(255,255,255,0.08)' : 'rgba(255,255,255,0.04)',
                        boxShadow: hasAccess
                          ? 'inset 2px 0 0 rgba(255,255,255,0.25)'
                          : 'inset 2px 0 0 rgba(255,255,255,0.12)',
                      },
                    }}
                  >
                    <Box sx={{ display: 'inline-flex', alignItems: 'center', minWidth: 0 }}>
                      <ListItemText
                        primary={viewLabel}
                        primaryTypographyProps={{
                          fontSize: '0.875rem',
                        }}
                      />
                      {!hasAccess ? (
                        <ProBadge
                          size="compact"
                          sx={{ ml: 0.75, mt: -0.35, pointerEvents: 'none', flexShrink: 0 }}
                        />
                      ) : null}
                    </Box>
                  </ListItemButton>
                );
              })}
            </List>
            {groupIndex < navGroups.length - 1 ? (
              <Divider sx={{ mx: 2, my: 2, borderColor: 'rgba(255,255,255,0.08)' }} />
            ) : null}
          </React.Fragment>
        );
      })}
    </List>
  );
};

export default Navigation;
