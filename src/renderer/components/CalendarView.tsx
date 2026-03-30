import React, { useState, useMemo } from 'react';
import { useTranslation } from 'react-i18next';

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
        className={`calendar-day ${isToday ? 'today' : ''} ${dayAppointments.length > 0 ? 'has-appointments' : ''}`}
      >
        <div className="calendar-day-number">{day}</div>
        <div className="calendar-day-appointments">
          {displayedAppointments.map(apt => {
            const time = new Date(apt.date).toLocaleTimeString(locale, {
              hour: '2-digit',
              minute: '2-digit',
            });
            return (
              <div
                key={apt.id}
                className={`calendar-appointment ${apt.cancelled ? 'cancelled' : ''}`}
                onClick={e => {
                  e.stopPropagation();
                  onAppointmentClick(apt);
                }}
                title={`${apt.patient.firstName} ${apt.patient.lastName} - ${time} - ${apt.duration}min - ${apt.price.toFixed(2)}€${apt.cancelled ? ` (${t('appointments.cancelled')})` : ''}`}
                style={apt.cancelled ? { opacity: 0.6, textDecoration: 'line-through' } : {}}
              >
                <span className="calendar-appointment-time">{time}</span>
                <span className="calendar-appointment-patient">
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
              className="calendar-see-all-btn"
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
    <div className="calendar-view">
      <div className="calendar-header">
        <Button type="button" variant="secondary" size="small" onClick={handlePreviousMonth}>
          ← {t('appointments.calendarPrev')}
        </Button>
        <div className="calendar-month-year">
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

      <div className="calendar-grid-container">
        <div className="calendar-grid">
          {/* Day names header */}
          {dayNames.map(dayName => (
            <div key={dayName} className="calendar-day-header">
              {dayName}
            </div>
          ))}

          {/* Empty cells for days before month starts */}
          {Array.from({ length: adjustedStartingDay }).map((_, index) => (
            <div key={`empty-${index}`} className="calendar-day empty"></div>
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
          <div className="calendar-day-appointments-list">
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
                    className={`calendar-appointment-item ${apt.cancelled ? 'cancelled' : ''}`}
                    onClick={() => {
                      onAppointmentClick(apt);
                      setSelectedDay(null);
                    }}
                    style={apt.cancelled ? { opacity: 0.6 } : {}}
                  >
                    <div className="calendar-appointment-item-time">{time}</div>
                    <div className="calendar-appointment-item-details">
                      <div className="calendar-appointment-item-patient">
                        {apt.patient.firstName} {apt.patient.lastName}
                        {apt.cancelled && (
                          <span style={{ color: '#dc3545', marginLeft: '0.5rem' }}>
                            ({t('appointments.cancelled')})
                          </span>
                        )}
                      </div>
                      <div className="calendar-appointment-item-info">
                        {apt.duration} min - {apt.price.toFixed(2)}€
                        {apt.notes && (
                          <span className="calendar-appointment-item-notes"> - {apt.notes}</span>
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
