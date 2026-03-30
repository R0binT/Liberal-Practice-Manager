import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Typography from '@mui/material/Typography';
import React, { useState, useMemo } from 'react';
import { useTranslation } from 'react-i18next';

import { pageLayoutSx } from '@/lib/layout-sx';

import type { BillingSession, Patient } from '../../shared/types';

import { Modal } from './shared';

interface CalendarViewProps {
  appointments: (BillingSession & { patient: Patient })[];
  currentMonth: Date;
  onMonthChange: (date: Date) => void;
  onAppointmentClick: (appointment: BillingSession & { patient: Patient }) => void;
}

const CalendarView: React.FC<CalendarViewProps> = ({
  appointments,
  currentMonth,
  onMonthChange,
  onAppointmentClick,
}) => {
  const { t, i18n } = useTranslation();
  const locale = i18n.language.startsWith('fr') ? 'fr-FR' : 'en-GB';

  const [selectedDay, setSelectedDay] = useState<{
    day: number;
    appointments: (BillingSession & { patient: Patient })[];
  } | null>(null);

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

  const monthNames = useMemo(() => {
    return Array.from({ length: 12 }, (_, i) =>
      new Date(2024, i, 1).toLocaleDateString(locale, { month: 'long' })
    );
  }, [locale]);

  const dayNames = useMemo(() => {
    return Array.from({ length: 7 }, (_, i) => {
      const day = new Date(2024, 0, 6 + i);
      return day.toLocaleDateString(locale, { weekday: 'short' });
    });
  }, [locale]);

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
          ...(isToday ? pageLayoutSx.calendarDayToday : {}),
          ...(dayAppointments.length > 0 ? pageLayoutSx.calendarDayHasAppointments : {}),
        }}
      >
        <Box sx={pageLayoutSx.calendarDayNumber}>{day}</Box>
        <Box sx={pageLayoutSx.calendarDayAppointments}>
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
                title={`${apt.patient.firstName} ${apt.patient.lastName} - ${time} - ${apt.duration}min - ${apt.price.toFixed(2)}€${apt.cancelled ? ` (${t('appointments.cancelled')})` : ''}`}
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

  return (
    <Box sx={pageLayoutSx.calendarView}>
      <Box sx={pageLayoutSx.calendarHeader}>
        <Button
          type="button"
          variant="outlined"
          color="secondary"
          size="small"
          onClick={handlePreviousMonth}
        >
          ← {t('appointments.calendarPrev')}
        </Button>
        <Box sx={pageLayoutSx.calendarMonthYear}>
          <Typography component="h3" sx={{ m: 0 }}>
            {monthNames[month]} {year}
          </Typography>
          <Button
            type="button"
            variant="outlined"
            color="secondary"
            size="small"
            onClick={handleToday}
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
        >
          {t('appointments.calendarNext')} →
        </Button>
      </Box>

      <Box sx={pageLayoutSx.calendarGridContainer}>
        <Box sx={pageLayoutSx.calendarGrid}>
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
              sx={[pageLayoutSx.calendarDay, pageLayoutSx.calendarDayEmpty]}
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
