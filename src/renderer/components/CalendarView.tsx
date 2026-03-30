import React, { useState, useMemo } from 'react';
import { useTranslation } from 'react-i18next';

import {
  CALENDAR_APPOINTMENT,
  CALENDAR_APPOINTMENT_CANCELLED,
  CALENDAR_APPOINTMENT_ITEM,
  CALENDAR_APPOINTMENT_ITEM_CANCELLED,
  CALENDAR_APPOINTMENT_ITEM_DETAILS,
  CALENDAR_APPOINTMENT_ITEM_INFO,
  CALENDAR_APPOINTMENT_ITEM_NOTES,
  CALENDAR_APPOINTMENT_ITEM_PATIENT,
  CALENDAR_APPOINTMENT_ITEM_TIME,
  CALENDAR_APPOINTMENT_PATIENT,
  CALENDAR_APPOINTMENT_TIME,
  CALENDAR_DAY,
  CALENDAR_DAY_APPOINTMENTS,
  CALENDAR_DAY_APPOINTMENTS_LIST,
  CALENDAR_DAY_EMPTY,
  CALENDAR_DAY_HAS_APPOINTMENTS,
  CALENDAR_DAY_HEADER,
  CALENDAR_DAY_NUMBER,
  CALENDAR_DAY_TODAY,
  CALENDAR_GRID,
  CALENDAR_GRID_CONTAINER,
  CALENDAR_HEADER,
  CALENDAR_MONTH_YEAR,
  CALENDAR_SEE_ALL_BTN,
  CALENDAR_VIEW,
} from '@/lib/layout-classes';
import { cn } from '@/lib/utils';

import type { BillingSession, Patient } from '../../shared/types';

import { Button, Modal } from './shared';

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
      <div
        key={day}
        className={cn(
          CALENDAR_DAY,
          isToday && CALENDAR_DAY_TODAY,
          dayAppointments.length > 0 && CALENDAR_DAY_HAS_APPOINTMENTS
        )}
      >
        <div className={CALENDAR_DAY_NUMBER}>{day}</div>
        <div className={CALENDAR_DAY_APPOINTMENTS}>
          {displayedAppointments.map(apt => {
            const time = new Date(apt.date).toLocaleTimeString(locale, {
              hour: '2-digit',
              minute: '2-digit',
            });
            return (
              <div
                key={apt.id}
                className={cn(
                  CALENDAR_APPOINTMENT,
                  apt.cancelled && CALENDAR_APPOINTMENT_CANCELLED
                )}
                onClick={e => {
                  e.stopPropagation();
                  onAppointmentClick(apt);
                }}
                title={`${apt.patient.firstName} ${apt.patient.lastName} - ${time} - ${apt.duration}min - ${apt.price.toFixed(2)}€${apt.cancelled ? ` (${t('appointments.cancelled')})` : ''}`}
              >
                <span className={CALENDAR_APPOINTMENT_TIME}>{time}</span>
                <span className={CALENDAR_APPOINTMENT_PATIENT}>
                  {apt.patient.firstName} {apt.patient.lastName.charAt(0)}.
                </span>
              </div>
            );
          })}
          {hasMore && (
            <Button
              type="button"
              variant="secondary"
              size="small"
              className={CALENDAR_SEE_ALL_BTN}
              onClick={e => {
                e.stopPropagation();
                setSelectedDay({ day, appointments: sortedAppointments });
              }}
            >
              {t('appointments.calendarSeeAll')} ({sortedAppointments.length})
            </Button>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className={CALENDAR_VIEW}>
      <div className={CALENDAR_HEADER}>
        <Button type="button" variant="secondary" size="small" onClick={handlePreviousMonth}>
          ← {t('appointments.calendarPrev')}
        </Button>
        <div className={CALENDAR_MONTH_YEAR}>
          <h3>
            {monthNames[month]} {year}
          </h3>
          <Button type="button" variant="secondary" size="small" onClick={handleToday}>
            {t('appointments.calendarToday')}
          </Button>
        </div>
        <Button type="button" variant="secondary" size="small" onClick={handleNextMonth}>
          {t('appointments.calendarNext')} →
        </Button>
      </div>

      <div className={CALENDAR_GRID_CONTAINER}>
        <div className={CALENDAR_GRID}>
          {/* Day names header */}
          {dayNames.map(dayName => (
            <div key={dayName} className={CALENDAR_DAY_HEADER}>
              {dayName}
            </div>
          ))}

          {/* Empty cells for days before month starts */}
          {Array.from({ length: adjustedStartingDay }).map((_, index) => (
            <div key={`empty-${index}`} className={cn(CALENDAR_DAY, CALENDAR_DAY_EMPTY)} />
          ))}

          {/* Days of the month */}
          {Array.from({ length: daysInMonth }, (_, i) => i + 1).map(day => renderDay(day))}
        </div>
      </div>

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
          <div className={CALENDAR_DAY_APPOINTMENTS_LIST}>
            {selectedDay.appointments
              .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime())
              .map(apt => {
                const date = new Date(apt.date);
                const time = date.toLocaleTimeString(locale, {
                  hour: '2-digit',
                  minute: '2-digit',
                });
                return (
                  <div
                    key={apt.id}
                    className={cn(
                      CALENDAR_APPOINTMENT_ITEM,
                      apt.cancelled && CALENDAR_APPOINTMENT_ITEM_CANCELLED
                    )}
                    onClick={() => {
                      onAppointmentClick(apt);
                      setSelectedDay(null);
                    }}
                  >
                    <div className={CALENDAR_APPOINTMENT_ITEM_TIME}>{time}</div>
                    <div className={CALENDAR_APPOINTMENT_ITEM_DETAILS}>
                      <div className={CALENDAR_APPOINTMENT_ITEM_PATIENT}>
                        {apt.patient.firstName} {apt.patient.lastName}
                        {apt.cancelled && (
                          <span className="ml-2 text-[#dc3545]">
                            ({t('appointments.cancelled')})
                          </span>
                        )}
                      </div>
                      <div className={CALENDAR_APPOINTMENT_ITEM_INFO}>
                        {apt.duration} min - {apt.price.toFixed(2)}€
                        {apt.notes && (
                          <span className={CALENDAR_APPOINTMENT_ITEM_NOTES}> - {apt.notes}</span>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
          </div>
        </Modal>
      )}
    </div>
  );
};

export default CalendarView;
