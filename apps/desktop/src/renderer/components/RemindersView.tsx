import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Checkbox from '@mui/material/Checkbox';
import FormControlLabel from '@mui/material/FormControlLabel';
import Typography from '@mui/material/Typography';
import React, { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

import {
  ensureDefaultReminderRules,
  listReminderRules,
  processDueReminders,
  updateReminderRule,
} from '@/application-client/reminders-client';
import { FeaturePageLayout } from '@/components/layout/FeaturePageLayout';
import { layoutSx } from '@/lib/layout-sx';
import { pageLayoutSx } from '@/lib/page-layout-sx';

import type { ReminderProcessingResult, ReminderRule } from '../../shared/types';
import { useNotificationContext } from '../contexts/NotificationContext';

const BACKGROUND_INTERVAL_MINUTES = 1;

const formatOffsetLabel = (
  minutesBeforeAppointment: number,
  t: (key: string) => string
): string => {
  if (minutesBeforeAppointment % (24 * 60) === 0 && minutesBeforeAppointment >= 24 * 60) {
    const days = minutesBeforeAppointment / (24 * 60);
    return t('reminders.offsetDays').replace('{{count}}', String(days));
  }
  if (minutesBeforeAppointment % 60 === 0 && minutesBeforeAppointment >= 60) {
    const hours = minutesBeforeAppointment / 60;
    return t('reminders.offsetHours').replace('{{count}}', String(hours));
  }
  return t('reminders.offsetMinutes').replace('{{count}}', String(minutesBeforeAppointment));
};

const RemindersView: React.FC = () => {
  const { t } = useTranslation();
  const { showSuccess, showError } = useNotificationContext();
  const [rules, setRules] = useState<ReminderRule[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isProcessing, setIsProcessing] = useState(false);
  const [lastResult, setLastResult] = useState<ReminderProcessingResult | null>(null);

  const loadRules = useCallback(async () => {
    setIsLoading(true);
    try {
      const loaded = await listReminderRules();
      setRules(loaded);
    } catch (error) {
      console.error('Failed to load reminder rules', error);
      showError(t('reminders.loadError'));
    } finally {
      setIsLoading(false);
    }
  }, [showError, t]);

  useEffect(() => {
    void loadRules();
  }, [loadRules]);

  const handleEnsureDefaults = async () => {
    try {
      const ensured = await ensureDefaultReminderRules();
      setRules(ensured);
      showSuccess(t('reminders.defaultsCreated'));
    } catch (error) {
      console.error('Failed to ensure default reminder rules', error);
      showError(t('reminders.ensureDefaultsError'));
    }
  };

  const handleToggleRule = async (rule: ReminderRule) => {
    if (rule.id === undefined) {
      return;
    }
    try {
      const updated = await updateReminderRule(rule.id, { isEnabled: !rule.isEnabled });
      setRules(current =>
        current.map(existing => (existing.id === updated.id ? updated : existing))
      );
    } catch (error) {
      console.error('Failed to update reminder rule', error);
      showError(t('reminders.updateError'));
    }
  };

  const handleProcessDue = async () => {
    setIsProcessing(true);
    try {
      const result = await processDueReminders();
      setLastResult(result);
      showSuccess(
        t('reminders.processSuccess', {
          sent: result.sentCount,
          failed: result.failedCount,
          scanned: result.scannedTasks,
        })
      );
    } catch (error) {
      console.error('Failed to process due reminders', error);
      showError(t('reminders.processError'));
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <FeaturePageLayout
      intro={
        <Typography component="p" sx={layoutSx.settingsDescription}>
          {t('reminders.description')}
        </Typography>
      }
    >
      <Box sx={[pageLayoutSx.contentSurface, layoutSx.settingsSection]}>
        <Typography component="h3" sx={layoutSx.settingsSectionTitle}>
          {t('reminders.rulesTitle')}
        </Typography>
        <Typography component="p" sx={layoutSx.settingsDescription}>
          {t('reminders.rulesDescription')}
        </Typography>
        <Typography component="p" sx={{ ...layoutSx.settingsDescription, mt: 1 }}>
          {t('reminders.backgroundProcessing', { minutes: BACKGROUND_INTERVAL_MINUTES })}
        </Typography>

        {isLoading ? (
          <Typography component="p" sx={layoutSx.settingsDescription}>
            {t('common.loading')}
          </Typography>
        ) : rules.length === 0 ? (
          <Box sx={{ mt: 2 }}>
            <Typography component="p" sx={layoutSx.settingsDescription}>
              {t('reminders.empty')}
            </Typography>
            <Button
              type="button"
              variant="contained"
              color="primary"
              sx={{ mt: 1.5 }}
              onClick={() => void handleEnsureDefaults()}
            >
              {t('reminders.createDefaults')}
            </Button>
          </Box>
        ) : (
          <Box component="ul" sx={{ mt: 2, pl: 2, m: 0 }}>
            {rules.map(rule => (
              <Box component="li" key={rule.id ?? rule.minutesBeforeAppointment} sx={{ mb: 1.5 }}>
                <FormControlLabel
                  control={
                    <Checkbox
                      checked={rule.isEnabled}
                      onChange={() => void handleToggleRule(rule)}
                      inputProps={{
                        'aria-label': formatOffsetLabel(rule.minutesBeforeAppointment, t),
                      }}
                    />
                  }
                  label={
                    <Box>
                      <Typography component="span" sx={layoutSx.settingsLabel}>
                        {formatOffsetLabel(rule.minutesBeforeAppointment, t)}
                      </Typography>
                      <Typography component="p" sx={layoutSx.settingsDescription}>
                        {t('reminders.channelEmail')}
                      </Typography>
                    </Box>
                  }
                />
              </Box>
            ))}
          </Box>
        )}

        <Box sx={[pageLayoutSx.filterControlsToolbar, { mt: 2 }]}>
          <Button
            type="button"
            variant="outlined"
            color="secondary"
            disabled={isProcessing}
            onClick={() => void handleProcessDue()}
          >
            {t('reminders.processNow')}
          </Button>
          <Button type="button" variant="text" color="secondary" onClick={() => void loadRules()}>
            {t('reminders.refresh')}
          </Button>
        </Box>

        {lastResult ? (
          <Box sx={{ mt: 2 }} role="status">
            <Typography component="p" sx={layoutSx.settingsDescription}>
              {t('reminders.lastRun', {
                scanned: lastResult.scannedTasks,
                sent: lastResult.sentCount,
                failed: lastResult.failedCount,
              })}
            </Typography>
          </Box>
        ) : null}
      </Box>
    </FeaturePageLayout>
  );
};

export default RemindersView;
