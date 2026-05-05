import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import ButtonBase from '@mui/material/ButtonBase';
import FormControl from '@mui/material/FormControl';
import InputLabel from '@mui/material/InputLabel';
import MenuItem from '@mui/material/MenuItem';
import Popover from '@mui/material/Popover';
import Select, { type SelectChangeEvent } from '@mui/material/Select';
import type { SxProps, Theme } from '@mui/material/styles';
import Typography from '@mui/material/Typography';
import React, { useState, useMemo, useCallback } from 'react';
import { useTranslation } from 'react-i18next';

import { pageLayoutSx } from '@/lib/layout-sx';

import type { BillingSession, Patient } from '../../shared/types';

import { Modal } from './shared';

interface CalendarViewProps {
  appointments: (BillingSession & { patient: Patient })[];
  currentMonth: Date;
  onMonthChange: (date: Date) => void;
  onAppointmentClick: (appointment: BillingSession & { patient: Patient }) => void;
  /** Merged onto the root panel (e.g. appointments full-page layout). */
  rootSx?: SxProps<Theme>;
  /** Stretch the grid to fill the parent height (appointments page). */
  fillViewport?: boolean;
}

const CalendarView: React.FC<CalendarViewProps> = ({
  appointments,
  currentMonth,
  onMonthChange,
  onAppointmentClick,
  rootSx,
  fillViewport = false,
}) => {
  const { t, i18n } = useTranslation();
  const locale = i18n.language.startsWith('fr') ? 'fr-FR' : 'en-GB';

  const [selectedDay, setSelectedDay] = useState<{
    day: number;
    appointments: (BillingSession & { patient: Patient })[];
  } | null>(null);
  const [monthYearAnchor, setMonthYearAnchor] = useState<HTMLElement | null>(null);

  const yearOptions = useMemo((): readonly number[] => {
    const currentRealYear = new Date().getFullYear();
    const fromYear = currentRealYear - 40;
    const toYear = currentRealYear + 20;
    return Array.from({ length: toYear - fromYear + 1 }, (_, index) => fromYear + index);
  }, []);

  const year = currentMonth.getFullYear();
  const month = currentMonth.getMonth();

  // Get first day of month and number of days
  const firstDay = new Date(year, month, 1);
  const lastDay = new Date(year, month + 1, 0);
  const daysInMonth = lastDay.getDate();
  const startingDayOfWeek = firstDay.getDay(); // 0 = Sunday, 6 = Saturday

  // Adjust for Monday as first day (French calendar)
  const adjustedStartingDay = startingDayOfWeek === 0 ? 6 : startingDayOfWeek - 1;

  // Get appointments for this month
  const monthAppointments = appointments.filter(apt => {
    const aptDate = new Date(apt.date);
    return aptDate.getFullYear() === year && aptDate.getMonth() === month;
  });

  // Group appointments by day
  const appointmentsByDay = new Map<number, (BillingSession & { patient: Patient })[]>();
  monthAppointments.forEach(apt => {
    const day = new Date(apt.date).getDate();
    const existing = appointmentsByDay.get(day) || [];
    existing.push(apt);
    appointmentsByDay.set(day, existing);
  });

  const handlePreviousMonth = () => {
    onMonthChange(new Date(year, month - 1, 1));
  };

  const handleNextMonth = () => {
    onMonthChange(new Date(year, month + 1, 1));
  };

  const handleToday = () => {
    onMonthChange(new Date());
  };

  const handleOpenMonthYearPicker = (event: React.MouseEvent<HTMLElement>): void => {
    setMonthYearAnchor(event.currentTarget);
  };

  const handleCloseMonthYearPicker = (): void => {
    setMonthYearAnchor(null);
  };

  const handlePickYear = (event: SelectChangeEvent<number>): void => {
    const nextYear = Number(event.target.value);
    onMonthChange(new Date(nextYear, month, 1));
  };

  const handlePickMonth = useCallback(
    (nextMonth: number): void => {
      onMonthChange(new Date(year, nextMonth, 1));
      setMonthYearAnchor(null);
    },
    [onMonthChange, year]
  );

  const monthNames = useMemo(() => {
    return Array.from({ length: 12 }, (_, i) =>
      new Date(2024, i, 1).toLocaleDateString(locale, { month: 'long' })
    );
  }, [locale]);

  const shortMonthNames = useMemo(() => {
    return Array.from({ length: 12 }, (_, i) =>
      new Date(2024, i, 1).toLocaleDateString(locale, { month: 'short' })
    );
  }, [locale]);

  const dayNames = useMemo(() => {
    return Array.from({ length: 7 }, (_, i) => {
      const day = new Date(2024, 0, 6 + i);
      return day.toLocaleDateString(locale, { weekday: 'short' });
    });
  }, [locale]);

  const weekRowCount = Math.ceil((adjustedStartingDay + daysInMonth) / 7);

  const renderDay = (day: number) => {
    const dayAppointments = appointmentsByDay.get(day) || [];
    const isToday =
      day === new Date().getDate() &&
      month === new Date().getMonth() &&
      year === new Date().getFullYear();

    // Sort appointments by time
    const sortedAppointments = [...dayAppointments].sort(
      (a, b) => new Date(a.date).getTime() - new Date(b.date).getTime()
    );

    const displayedAppointments = sortedAppointments.slice(0, 2);
    const hasMore = sortedAppointments.length > 2;

    return (
      <Box
        key={day}
        sx={{
          ...pageLayoutSx.calendarDay,
          ...(fillViewport
            ? { minHeight: 0, minWidth: 0, height: '100%', overflow: 'hidden' }
            : {}),
          ...(isToday ? pageLayoutSx.calendarDayToday : {}),
          ...(dayAppointments.length > 0 ? pageLayoutSx.calendarDayHasAppointments : {}),
        }}
      >
        <Box sx={pageLayoutSx.calendarDayNumber}>{day}</Box>
        <Box
          sx={[
            pageLayoutSx.calendarDayAppointments,
            ...(fillViewport ? [{ overflowY: 'auto' as const }] : []),
          ]}
        >
          {displayedAppointments.map(apt => {
            const time = new Date(apt.date).toLocaleTimeString(locale, {
              hour: '2-digit',
              minute: '2-digit',
            });
            return (
              <Box
                key={apt.id}
                sx={{
                  ...pageLayoutSx.calendarAppointment,
                  ...(apt.cancelled ? pageLayoutSx.calendarAppointmentCancelled : {}),
                }}
                onClick={(e: React.MouseEvent) => {
                  e.stopPropagation();
                  onAppointmentClick(apt);
                }}
                title={`${apt.patient.firstName} ${apt.patient.lastName} - ${time} - ${apt.duration}min - ${apt.price.toFixed(2)}€${apt.cancelled ? ` (${t('appointments.cancelled')})` : ''}${apt.noShow ? ` (${t('appointments.noShow')})` : ''}`}
              >
                <Box component="span" sx={pageLayoutSx.calendarAppointmentTime}>
                  {time}
                </Box>
                <Box component="span" sx={pageLayoutSx.calendarAppointmentPatient}>
                  {apt.patient.firstName} {apt.patient.lastName.charAt(0)}.
                </Box>
              </Box>
            );
          })}
          {hasMore && (
            <Box
              component="button"
              type="button"
              sx={pageLayoutSx.calendarSeeAllBtn}
              onClick={(e: React.MouseEvent) => {
                e.stopPropagation();
                setSelectedDay({ day, appointments: sortedAppointments });
              }}
            >
              {t('appointments.calendarSeeAll')} ({sortedAppointments.length})
            </Box>
          )}
        </Box>
      </Box>
    );
  };

  const rootBoxSx = (
    rootSx == null
      ? pageLayoutSx.calendarView
      : [pageLayoutSx.calendarView, ...(Array.isArray(rootSx) ? rootSx : [rootSx])]
  ) as SxProps<Theme>;

  const headerSx = (
    fillViewport
      ? [
          pageLayoutSx.calendarHeader,
          { flexShrink: 0, mb: 1.5 },
          {
            '& .MuiButton-root': {
              flexShrink: 1,
              minWidth: 0,
            },
          },
        ]
      : pageLayoutSx.calendarHeader
  ) as SxProps<Theme>;

  const gridContainerSx: SxProps<Theme> = fillViewport
    ? {
        ...pageLayoutSx.calendarGridContainer,
        display: 'flex',
        flexDirection: 'column',
        minWidth: 0,
        overflowX: 'hidden',
        overflowY: 'auto',
      }
    : pageLayoutSx.calendarGridContainer;

  const gridSx: SxProps<Theme> = fillViewport
    ? {
        ...pageLayoutSx.calendarGrid,
        flex: 1,
        minHeight: 0,
        minWidth: 0,
        gridTemplateRows: `auto repeat(${weekRowCount}, minmax(var(--calendar-day-min-height), 1fr))`,
      }
    : pageLayoutSx.calendarGrid;

  return (
    <Box sx={rootBoxSx}>
      <Box sx={headerSx}>
        <Button
          type="button"
          variant="outlined"
          color="secondary"
          size="small"
          onClick={handlePreviousMonth}
          sx={{ minWidth: { xs: 0, sm: 88 }, px: { xs: 1, sm: 1.5 } }}
        >
          ← {t('appointments.calendarPrev')}
        </Button>
        <Box sx={pageLayoutSx.calendarMonthYear}>
          <ButtonBase
            type="button"
            onClick={handleOpenMonthYearPicker}
            aria-haspopup="true"
            aria-expanded={monthYearAnchor != null ? true : false}
            aria-label={t('appointments.calendarChoosePeriodAria')}
            sx={{
              borderRadius: 1,
              px: 0.75,
              py: 0.25,
              color: 'inherit',
              textAlign: 'center',
              '&:hover': { bgcolor: 'action.hover' },
              '&:focus-visible': {
                outline: '2px solid',
                outlineColor: 'primary.main',
                outlineOffset: 2,
              },
            }}
          >
            <Typography component="h3" sx={{ m: 0, fontSize: 'inherit', fontWeight: 'inherit' }}>
              {monthNames[month]} {year}
            </Typography>
          </ButtonBase>
          <Button
            type="button"
            variant="outlined"
            color="secondary"
            size="small"
            onClick={handleToday}
            sx={{ minWidth: { xs: 0, sm: 72 }, px: { xs: 1, sm: 1.5 } }}
          >
            {t('appointments.calendarToday')}
          </Button>
        </Box>
        <Button
          type="button"
          variant="outlined"
          color="secondary"
          size="small"
          onClick={handleNextMonth}
          sx={{ minWidth: { xs: 0, sm: 88 }, px: { xs: 1, sm: 1.5 } }}
        >
          {t('appointments.calendarNext')} →
        </Button>
      </Box>

      <Popover
        open={monthYearAnchor != null}
        anchorEl={monthYearAnchor}
        onClose={handleCloseMonthYearPicker}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
        transformOrigin={{ vertical: 'top', horizontal: 'center' }}
        slotProps={{
          paper: {
            sx: { p: 2, minWidth: 280, maxWidth: 'min(100vw - 24px, 360px)' },
          },
        }}
      >
        <Typography component="h4" variant="subtitle2" sx={{ m: 0, mb: 1.5, fontWeight: 600 }}>
          {t('appointments.calendarGoToTitle')}
        </Typography>
        <FormControl fullWidth size="small" sx={{ mb: 2 }}>
          <InputLabel id="calendar-year-select-label">{t('appointments.calendarYear')}</InputLabel>
          <Select<number>
            labelId="calendar-year-select-label"
            id="calendar-year-select"
            label={t('appointments.calendarYear')}
            value={year}
            onChange={handlePickYear}
            MenuProps={{ PaperProps: { sx: { maxHeight: 280 } } }}
          >
            {yearOptions.map(optionYear => (
              <MenuItem key={optionYear} value={optionYear}>
                {optionYear}
              </MenuItem>
            ))}
          </Select>
        </FormControl>
        <Box
          sx={{
            display: 'grid',
            gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
            gap: 0.75,
          }}
        >
          {shortMonthNames.map((label, index) => (
            <Button
              key={index}
              type="button"
              size="small"
              variant={index === month ? 'contained' : 'outlined'}
              color={index === month ? 'primary' : 'secondary'}
              onClick={() => handlePickMonth(index)}
              sx={{ minWidth: 0, px: 0.5, fontSize: '0.75rem', lineHeight: 1.2 }}
            >
              {label}
            </Button>
          ))}
        </Box>
      </Popover>

      <Box sx={gridContainerSx}>
        <Box sx={gridSx}>
          {/* Day names header */}
          {dayNames.map(dayName => (
            <Box key={dayName} sx={pageLayoutSx.calendarDayHeader}>
              {dayName}
            </Box>
          ))}

          {/* Empty cells for days before month starts */}
          {Array.from({ length: adjustedStartingDay }).map((_, index) => (
            <Box
              key={`empty-${index}`}
              sx={[
                pageLayoutSx.calendarDay,
                pageLayoutSx.calendarDayEmpty,
                ...(fillViewport
                  ? [{ minHeight: 0, minWidth: 0, height: '100%', overflow: 'hidden' }]
                  : []),
              ]}
            />
          ))}

          {/* Days of the month */}
          {Array.from({ length: daysInMonth }, (_, i) => i + 1).map(day => renderDay(day))}
        </Box>
      </Box>

      {/* Modal for showing all appointments of a day */}
      {selectedDay && (
        <Modal
          isOpen={true}
          onClose={() => setSelectedDay(null)}
          title={t('appointments.calendarAppointmentsFor', {
            day: selectedDay.day,
            month: monthNames[month],
            year,
          })}
          maxWidth="700px"
        >
          <Box sx={pageLayoutSx.calendarDayAppointmentsList}>
            {selectedDay.appointments
              .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime())
              .map(apt => {
                const date = new Date(apt.date);
                const time = date.toLocaleTimeString(locale, {
                  hour: '2-digit',
                  minute: '2-digit',
                });
                return (
                  <Box
                    key={apt.id}
                    sx={{
                      ...pageLayoutSx.calendarAppointmentItem,
                      ...(apt.cancelled ? pageLayoutSx.calendarAppointmentItemCancelled : {}),
                    }}
                    onClick={() => {
                      onAppointmentClick(apt);
                      setSelectedDay(null);
                    }}
                  >
                    <Box sx={pageLayoutSx.calendarAppointmentItemTime}>{time}</Box>
                    <Box sx={pageLayoutSx.calendarAppointmentItemDetails}>
                      <Box sx={pageLayoutSx.calendarAppointmentItemPatient}>
                        {apt.patient.firstName} {apt.patient.lastName}
                        {apt.cancelled && (
                          <Box component="span" sx={{ ml: 1, color: '#dc3545' }}>
                            ({t('appointments.cancelled')})
                          </Box>
                        )}
                        {apt.noShow && (
                          <Box component="span" sx={{ ml: 1, color: '#dc3545' }}>
                            ({t('appointments.noShow')})
                          </Box>
                        )}
                      </Box>
                      <Box sx={pageLayoutSx.calendarAppointmentItemInfo}>
                        {apt.duration} min - {apt.price.toFixed(2)}€
                        {apt.notes && (
                          <Box component="span" sx={pageLayoutSx.calendarAppointmentItemNotes}>
                            {' '}
                            - {apt.notes}
                          </Box>
                        )}
                      </Box>
                    </Box>
                  </Box>
                );
              })}
          </Box>
        </Modal>
      )}
    </Box>
  );
};

export default CalendarView;
