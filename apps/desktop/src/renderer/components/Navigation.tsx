import AccountCircleOutlinedIcon from '@mui/icons-material/AccountCircleOutlined';
import AlarmOutlinedIcon from '@mui/icons-material/AlarmOutlined';
import BackupOutlinedIcon from '@mui/icons-material/BackupOutlined';
import BarChartOutlinedIcon from '@mui/icons-material/BarChartOutlined';
import CalendarMonthOutlinedIcon from '@mui/icons-material/CalendarMonthOutlined';
import DescriptionOutlinedIcon from '@mui/icons-material/DescriptionOutlined';
import EmailOutlinedIcon from '@mui/icons-material/EmailOutlined';
import FolderOpenOutlinedIcon from '@mui/icons-material/FolderOpenOutlined';
import PeopleOutlineIcon from '@mui/icons-material/PeopleOutline';
import PrivacyTipOutlinedIcon from '@mui/icons-material/PrivacyTipOutlined';
import ReceiptLongOutlinedIcon from '@mui/icons-material/ReceiptLongOutlined';
import RequestQuoteOutlinedIcon from '@mui/icons-material/RequestQuoteOutlined';
import SecurityOutlinedIcon from '@mui/icons-material/SecurityOutlined';
import SettingsOutlinedIcon from '@mui/icons-material/SettingsOutlined';
import Box from '@mui/material/Box';
import Divider from '@mui/material/Divider';
import List from '@mui/material/List';
import ListItemButton from '@mui/material/ListItemButton';
import ListItemIcon from '@mui/material/ListItemIcon';
import ListItemText from '@mui/material/ListItemText';
import ListSubheader from '@mui/material/ListSubheader';
import type { SvgIconProps } from '@mui/material/SvgIcon';
import React, { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation } from 'react-router-dom';

import { pathToView } from '@/routes/path-utils';

import { ViewName } from '../../shared/types/common';

import ProBadge from './shared/ProBadge';

interface NavigationProps {
  onNavigate: (view: ViewName) => void;
  canAccessView: (view: ViewName) => boolean;
}

interface NavGroup {
  label: string;
  views: ViewName[];
}

type NavIconComponent = React.ComponentType<SvgIconProps>;

const getViewIcon = (view: ViewName): NavIconComponent => {
  switch (view) {
    case ViewName.PATIENTS:
      return PeopleOutlineIcon;
    case ViewName.APPOINTMENTS:
      return CalendarMonthOutlinedIcon;
    case ViewName.BILLING:
      return ReceiptLongOutlinedIcon;
    case ViewName.INVOICE_HISTORY:
      return DescriptionOutlinedIcon;
    case ViewName.MONTHLY_REVENUE:
      return BarChartOutlinedIcon;
    case ViewName.QUOTES:
      return RequestQuoteOutlinedIcon;
    case ViewName.QUOTES_HISTORY:
      return FolderOpenOutlinedIcon;
    case ViewName.PRACTITIONER:
      return AccountCircleOutlinedIcon;
    case ViewName.EMAIL_CONFIG:
      return EmailOutlinedIcon;
    case ViewName.REMINDERS:
      return AlarmOutlinedIcon;
    case ViewName.SETTINGS:
      return SettingsOutlinedIcon;
    case ViewName.SECURITY:
      return SecurityOutlinedIcon;
    case ViewName.BACKUP_RESTORE:
      return BackupOutlinedIcon;
    case ViewName.GDPR:
      return PrivacyTipOutlinedIcon;
    default:
      return SettingsOutlinedIcon;
  }
};

const Navigation: React.FC<NavigationProps> = ({ onNavigate, canAccessView }) => {
  const { t } = useTranslation();
  const { pathname } = useLocation();
  const currentView = pathToView(pathname);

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
          ViewName.REMINDERS,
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
      case ViewName.REMINDERS:
        return t('navigation.reminders');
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
        py: 1,
        px: 0,
      }}
    >
      {navGroups.map((group, groupIndex) => {
        const groupId = `nav-group-${groupIndex}`;

        return (
          <React.Fragment key={group.label}>
            <ListSubheader
              id={groupId}
              component="div"
              disableSticky
              sx={{
                bgcolor: 'background.paper',
                color: 'text.secondary',
                fontSize: '0.6875rem',
                fontWeight: 700,
                lineHeight: 1.35,
                letterSpacing: '0.08em',
                textTransform: 'uppercase',
                whiteSpace: 'normal',
                overflowWrap: 'break-word',
                wordBreak: 'break-word',
                height: 'auto',
                py: 1,
                pr: 2,
                pl: 2,
              }}
            >
              {group.label}
            </ListSubheader>
            <List dense disablePadding sx={{ py: 0.5 }}>
              {group.views.map(view => {
                const isItemActive = currentView === view;
                const viewLabel = getViewLabel(view);
                const hasAccess = canAccessView(view);
                const Icon = getViewIcon(view);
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
                      py: 1,
                      opacity: hasAccess ? 1 : 0.55,
                      color: hasAccess ? 'text.primary' : 'text.disabled',
                      '& .MuiListItemIcon-root': {
                        color: isItemActive
                          ? 'primary.main'
                          : hasAccess
                            ? 'text.secondary'
                            : 'text.disabled',
                      },
                      '&.Mui-selected .MuiListItemIcon-root': {
                        color: 'primary.main',
                      },
                    }}
                  >
                    <ListItemIcon>
                      <Icon fontSize="small" aria-hidden />
                    </ListItemIcon>
                    <ListItemText
                      primary={
                        <Box
                          component="span"
                          sx={{
                            display: 'flex',
                            flexWrap: 'wrap',
                            alignItems: 'center',
                            gap: 0.75,
                            columnGap: 0.75,
                            rowGap: 0.25,
                            minWidth: 0,
                          }}
                        >
                          <Box
                            component="span"
                            sx={{
                              minWidth: 0,
                              flex: '1 1 auto',
                              whiteSpace: 'normal',
                              overflowWrap: 'break-word',
                              wordBreak: 'break-word',
                            }}
                          >
                            {viewLabel}
                          </Box>
                          {!hasAccess ? (
                            <ProBadge
                              size="compact"
                              sx={{ flexShrink: 0, pointerEvents: 'none' }}
                            />
                          ) : null}
                        </Box>
                      }
                      primaryTypographyProps={{
                        component: 'div',
                        variant: 'body2',
                        fontWeight: isItemActive ? 600 : 500,
                        noWrap: false,
                        sx: {
                          whiteSpace: 'normal',
                          overflowWrap: 'break-word',
                          wordBreak: 'break-word',
                        },
                      }}
                    />
                  </ListItemButton>
                );
              })}
            </List>
            {groupIndex < navGroups.length - 1 ? (
              <Divider sx={{ my: 1, mx: 2, borderColor: 'divider' }} />
            ) : null}
          </React.Fragment>
        );
      })}
    </List>
  );
};

export default Navigation;
