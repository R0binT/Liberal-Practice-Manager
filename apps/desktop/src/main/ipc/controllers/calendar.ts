import { CommercialFeatureKey } from '../../../shared/types';
import { calendarSyncService } from '../../adapters/calendar/calendar-sync';
import { ensureEntitled, ensureUnlocked } from '../../adapters/security';
import { IPC_CHANNELS } from '../../config/constants';
import { createErrorResponse } from '../../utils/errors';
import { logger } from '../../utils/logger';
import { handleFromTrustedRenderer } from '../guards/trustedRenderer';

export function registerCalendarHandlers(): void {
  handleFromTrustedRenderer(IPC_CHANNELS.CALENDAR_SYNC_GET_STATUS, async () => {
    ensureUnlocked();
    ensureEntitled(CommercialFeatureKey.ADVANCED_SYNC);
    return calendarSyncService.getStatus();
  });

  handleFromTrustedRenderer(
    IPC_CHANNELS.CALENDAR_SYNC_SAVE_CONFIG,
    async (_event, input: { enabled: boolean; defaultCalendarId?: string }) => {
      try {
        ensureUnlocked();
        ensureEntitled(CommercialFeatureKey.ADVANCED_SYNC);
        calendarSyncService.saveConfig(input);
        return await calendarSyncService.getStatus();
      } catch (error) {
        logger.error('Failed to save calendar sync config', error);
        return createErrorResponse(error);
      }
    }
  );

  handleFromTrustedRenderer(
    IPC_CHANNELS.CALENDAR_SYNC_APPOINTMENT,
    async (_event, appointmentId: number) => {
      try {
        ensureUnlocked();
        ensureEntitled(CommercialFeatureKey.ADVANCED_SYNC);
        await calendarSyncService.syncAppointment(appointmentId);
        return { success: true };
      } catch (error) {
        logger.error('Failed to sync appointment to calendar', error, { appointmentId });
        return createErrorResponse(error);
      }
    }
  );

  handleFromTrustedRenderer(IPC_CHANNELS.CALENDAR_SYNC_UPCOMING, async () => {
    try {
      ensureUnlocked();
      ensureEntitled(CommercialFeatureKey.ADVANCED_SYNC);
      const syncedCount = await calendarSyncService.syncUpcoming();
      return { success: true, syncedCount };
    } catch (error) {
      logger.error('Failed to sync upcoming appointments', error);
      return createErrorResponse(error);
    }
  });
}
