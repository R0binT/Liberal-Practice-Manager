import React, { useState, useEffect, useMemo } from 'react';
import { useTranslation } from 'react-i18next';

import type { Invoice, BillingSession, Patient } from '../../shared/types';
import { useNotificationContext } from '../contexts/NotificationContext';

import PatientDetailModal from './PatientDetailModal';
import { Button, EmptyState } from './shared';

interface PatientMonthlyData {
  patientName: string;
  patientId?: number;
  totalAmount: number;
  totalAppointments: number;
}

interface MonthlyData {
  monthKey: string;
  monthLabel: string;
  patients: PatientMonthlyData[];
  total: number;
  totalAppointments: number;
  /** Total amount from past appointments only (for the most recent month) */
  totalPastAmount?: number;
}

interface MonthlyRevenueViewProps {
  onViewPatient?: (id: number) => void;
}

const MonthlyRevenueView: React.FC<MonthlyRevenueViewProps> = ({ onViewPatient }) => {
  const { t } = useTranslation();
  const { showSuccess, showError } = useNotificationContext();
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [appointments, setAppointments] = useState<(BillingSession & { patient: Patient })[]>([]);
  const [selectedMonthKeys, setSelectedMonthKeys] = useState<Set<string>>(new Set());
  const [isExporting, setIsExporting] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [isInitialLoad, setIsInitialLoad] = useState(true);
  const [detailPatientId, setDetailPatientId] = useState<number | null>(null);

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    try {
      const [loadedInvoices, loadedAppointments] = await Promise.all([
        window.electronAPI.invoices.getAll(),
        window.electronAPI.billing.getAll(),
      ]);
      setInvoices(loadedInvoices);
      setAppointments(loadedAppointments);

      // On initial load, select all months. On refresh, preserve existing selections
      setSelectedMonthKeys(prev => {
        if (isInitialLoad) {
          setIsInitialLoad(false);
          // Get all unique month keys from both invoices and appointments
          const monthKeys = new Set<string>();

          // Add months from invoices
          loadedInvoices.forEach(inv => {
            const date = inv.periodEnd
              ? new Date(inv.periodEnd)
              : inv.periodStart
                ? new Date(inv.periodStart)
                : new Date(inv.createdAt);
            const monthKey = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
            monthKeys.add(monthKey);
          });

          // Add months from appointments
          loadedAppointments.forEach(apt => {
            const date = new Date(apt.date);
            const monthKey = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
            monthKeys.add(monthKey);
          });

          return monthKeys;
        } else {
          // Preserve existing selections
          return prev;
        }
      });
    } catch (error) {
      console.error('Error loading data:', error);
      showError(t('monthlyRevenue.loadError'));
    }
  };

  // Create a set of appointment IDs that are already invoiced
  const _invoicedAppointmentIds = useMemo(() => {
    const ids = new Set<number>();
    invoices.forEach(invoice => {
      invoice.sessions?.forEach(session => {
        if (session.id) {
          ids.add(session.id);
        }
      });
    });
    return ids;
  }, [invoices]);

  // Group appointments by month and patient
  // Use appointments (not just invoices) to show all revenue
  const monthlyData = useMemo(() => {
    const grouped: { [monthKey: string]: MonthlyData } = {};

    // Process all appointments (exclude cancelled ones from revenue)
    appointments.forEach(appointment => {
      // Skip cancelled appointments for revenue calculation
      if (appointment.cancelled) {
        return;
      }

      const date = new Date(appointment.date);
      const monthKey = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
      const monthLabel = date.toLocaleDateString('fr-FR', { year: 'numeric', month: 'long' });
      const patientName = `${appointment.patient.firstName} ${appointment.patient.lastName}`;

      if (!grouped[monthKey]) {
        grouped[monthKey] = {
          monthKey,
          monthLabel,
          patients: [],
          total: 0,
          totalAppointments: 0,
        };
      }

      // Find or create patient entry for this month
      let patientData = grouped[monthKey].patients.find(p => p.patientName === patientName);
      if (!patientData) {
        patientData = {
          patientName,
          patientId: appointment.patient.id,
          totalAmount: 0,
          totalAppointments: 0,
        };
        grouped[monthKey].patients.push(patientData);
      }
      // Ensure patientId is set if we have it (first appointment wins)
      if (appointment.patient.id != null && patientData.patientId == null) {
        patientData.patientId = appointment.patient.id;
      }

      patientData.totalAmount += appointment.price;
      patientData.totalAppointments += 1;
      grouped[monthKey].total += appointment.price;
      grouped[monthKey].totalAppointments += 1;
    });

    // Sort patients within each month alphabetically
    Object.values(grouped).forEach(month => {
      month.patients.sort((a, b) => a.patientName.localeCompare(b.patientName));
    });

    const sortedMonths = Object.values(grouped).sort((a, b) =>
      b.monthKey.localeCompare(a.monthKey)
    );

    // For the most recent month, compute total from past appointments only
    if (sortedMonths.length > 0) {
      const mostRecentMonthKey = sortedMonths[0].monthKey;
      const startOfToday = new Date();
      startOfToday.setHours(0, 0, 0, 0);
      let totalPast = 0;
      appointments.forEach(appointment => {
        if (appointment.cancelled) return;
        const date = new Date(appointment.date);
        const monthKey = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
        if (monthKey === mostRecentMonthKey && date < startOfToday) {
          totalPast += appointment.price;
        }
      });
      sortedMonths[0].totalPastAmount = totalPast;
    }

    return sortedMonths;
  }, [appointments, invoices]);

  // Filter monthly data based on search query
  const filteredMonthlyData = useMemo(() => {
    if (!searchQuery.trim()) {
      return monthlyData;
    }
    const query = searchQuery.toLowerCase();
    return monthlyData
      .map(month => ({
        ...month,
        patients: month.patients.filter(p => p.patientName.toLowerCase().includes(query)),
      }))
      .filter(month => month.patients.length > 0);
  }, [monthlyData, searchQuery]);

  // Show all months (selection only affects export)
  const displayMonthlyData = useMemo(() => {
    return filteredMonthlyData;
  }, [filteredMonthlyData]);

  // Calculate totals for selected months only (for export)
  const selectedMonthlyData = useMemo(() => {
    return filteredMonthlyData.filter(month => selectedMonthKeys.has(month.monthKey));
  }, [filteredMonthlyData, selectedMonthKeys]);

  const grandTotal = useMemo(() => {
    return selectedMonthlyData.reduce((sum, month) => sum + month.total, 0);
  }, [selectedMonthlyData]);

  const grandTotalAppointments = useMemo(() => {
    return selectedMonthlyData.reduce((sum, month) => sum + month.totalAppointments, 0);
  }, [selectedMonthlyData]);

  const handleToggleMonth = (monthKey: string) => {
    const newSelected = new Set(selectedMonthKeys);
    if (newSelected.has(monthKey)) {
      newSelected.delete(monthKey);
    } else {
      newSelected.add(monthKey);
    }
    setSelectedMonthKeys(newSelected);
  };

  const handleSelectAllMonths = () => {
    const allMonthKeys = new Set(monthlyData.map(m => m.monthKey));
    setSelectedMonthKeys(allMonthKeys);
  };

  const handleDeselectAllMonths = () => {
    setSelectedMonthKeys(new Set());
  };

  const handleExport = async () => {
    if (selectedMonthKeys.size === 0) {
      showError(t('monthlyRevenue.noMonthsSelected'));
      return;
    }

    // Get all appointment IDs from selected months
    const selectedAppointmentIds: number[] = [];
    appointments.forEach(appointment => {
      const date = new Date(appointment.date);
      const monthKey = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
      if (selectedMonthKeys.has(monthKey) && appointment.id) {
        selectedAppointmentIds.push(appointment.id);
      }
    });

    // Also get invoice IDs from selected months (for the detail sheet)
    const selectedInvoiceIds: number[] = [];
    invoices.forEach(invoice => {
      const date = invoice.periodEnd
        ? new Date(invoice.periodEnd)
        : invoice.periodStart
          ? new Date(invoice.periodStart)
          : new Date(invoice.createdAt);
      const monthKey = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
      if (selectedMonthKeys.has(monthKey) && invoice.id) {
        selectedInvoiceIds.push(invoice.id);
      }
    });

    // For now, we'll export using invoices (we'll need to update the export handler later)
    // But we can combine both if needed
    if (selectedInvoiceIds.length === 0 && selectedAppointmentIds.length === 0) {
      showError(t('monthlyRevenue.noInvoicesSelected'));
      return;
    }

    setIsExporting(true);
    try {
      // Pass selected month keys directly to ensure all selected months are included
      const selectedMonthKeysArray = Array.from(selectedMonthKeys);
      const result =
        await window.electronAPI.data.exportMonthlyRevenueByMonths(selectedMonthKeysArray);
      if (result.success && result.path) {
        showSuccess(t('monthlyRevenue.exportSuccess', { path: result.path }), result.path);
      } else if (result.cancelled) {
        // User cancelled, that's fine
      } else {
        showError(t('monthlyRevenue.exportError', { error: result.error || t('common.error') }));
      }
    } catch (error) {
      console.error('Error exporting monthly revenue:', error);
      showError(t('monthlyRevenue.exportError', { error: t('common.error') }));
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <div className="view active">
      <div className="view-header">
        <h2>{t('monthlyRevenue.title')}</h2>
        <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
          <Button
            type="button"
            variant="secondary"
            size="small"
            onClick={loadData}
            title={t('monthlyRevenue.refresh')}
          >
            🔄 {t('monthlyRevenue.refresh')}
          </Button>
          <Button
            type="button"
            variant="primary"
            onClick={handleExport}
            disabled={selectedMonthKeys.size === 0 || isExporting}
          >
            {isExporting ? t('common.loading') : `📊 ${t('monthlyRevenue.exportToExcel')}`}
          </Button>
        </div>
      </div>

      {displayMonthlyData.length > 0 && (
        <div
          style={{
            marginBottom: '1rem',
            padding: '1rem',
            backgroundColor: 'var(--color-primary-light)',
            borderRadius: '8px',
            border: '2px solid var(--color-primary)',
          }}
        >
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: '1rem',
            }}
          >
            <h3 style={{ margin: 0 }}>{t('monthlyRevenue.grandTotal')}</h3>
            <div style={{ display: 'flex', gap: '2rem', alignItems: 'center' }}>
              <div style={{ textAlign: 'right' }}>
                <div style={{ fontSize: '0.9rem', color: 'var(--color-text-secondary)' }}>
                  {grandTotalAppointments} {t('monthlyRevenue.appointments')}
                </div>
                <strong style={{ fontSize: '1.5rem' }}>{grandTotal.toFixed(2)} €</strong>
              </div>
            </div>
          </div>
        </div>
      )}

      <div
        style={{
          marginBottom: '1rem',
          display: 'flex',
          gap: '1rem',
          flexWrap: 'wrap',
          alignItems: 'center',
        }}
      >
        <div style={{ flex: 1, minWidth: '200px' }}>
          <input
            type="text"
            placeholder={t('monthlyRevenue.searchPlaceholder')}
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            style={{
              width: '100%',
              padding: '0.5rem',
              borderRadius: '4px',
              border: '1px solid var(--color-border)',
              fontSize: '0.9rem',
            }}
          />
        </div>
      </div>

      <div
        style={{
          marginBottom: '1rem',
          padding: '1rem',
          backgroundColor: 'var(--color-surface)',
          borderRadius: '8px',
        }}
      >
        <p style={{ margin: 0, fontSize: '0.9rem' }}>
          <strong>{t('monthlyRevenue.selectedMonths')}:</strong> {selectedMonthKeys.size} /{' '}
          {monthlyData.length} •<strong> {t('monthlyRevenue.totalAmount')}:</strong>{' '}
          {grandTotal.toFixed(2)} € •<strong> {t('monthlyRevenue.totalAppointments')}:</strong>{' '}
          {grandTotalAppointments}
          {searchQuery && (
            <>
              {' '}
              • <strong>{t('monthlyRevenue.filtered')}:</strong>{' '}
              {displayMonthlyData.reduce((sum, m) => sum + m.patients.length, 0)}{' '}
              {t('monthlyRevenue.patients')}
            </>
          )}
        </p>
        <p
          style={{
            margin: '0.5rem 0 0 0',
            fontSize: '0.85rem',
            color: 'var(--color-text-secondary)',
            fontStyle: 'italic',
          }}
        >
          {t('monthlyRevenue.selectionHint')}
        </p>
      </div>

      {displayMonthlyData.length === 0 ? (
        <EmptyState description={t('monthlyRevenue.noData')} />
      ) : (
        <>
          <div
            style={{
              marginBottom: '1rem',
              display: 'flex',
              gap: '0.5rem',
              alignItems: 'center',
            }}
          >
            <Button
              type="button"
              variant="secondary"
              size="small"
              onClick={handleSelectAllMonths}
              disabled={selectedMonthKeys.size === monthlyData.length}
            >
              {t('monthlyRevenue.selectAllMonths')}
            </Button>
            <Button
              type="button"
              variant="secondary"
              size="small"
              onClick={handleDeselectAllMonths}
              disabled={selectedMonthKeys.size === 0}
            >
              {t('monthlyRevenue.deselectAllMonths')}
            </Button>
          </div>
          <div className="list-container list-container--page-bg">
            {displayMonthlyData.map(month => {
              const isMonthSelected = selectedMonthKeys.has(month.monthKey);
              return (
                <div key={month.monthKey} className="invoice-item" style={{ marginBottom: '1rem' }}>
                  <div
                    className="invoice-header"
                    style={{ cursor: 'pointer' }}
                    onClick={() => handleToggleMonth(month.monthKey)}
                  >
                    <div
                      className="invoice-info"
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '0.75rem',
                        flex: '0 1 auto',
                      }}
                    >
                      <input
                        type="checkbox"
                        checked={isMonthSelected}
                        onChange={() => handleToggleMonth(month.monthKey)}
                        onClick={e => e.stopPropagation()}
                        style={{ cursor: 'pointer', width: '18px', height: '18px' }}
                      />
                      <div style={{ display: 'flex', flexDirection: 'row', alignItems: 'center' }}>
                        <h3>{month.monthLabel}</h3>
                        <p style={{ marginLeft: '1rem', color: 'var(--color-text-secondary)' }}>
                          {month.patients.length} {t('monthlyRevenue.patients')} •{' '}
                          {month.totalAppointments} {t('monthlyRevenue.appointments')}
                        </p>
                      </div>
                    </div>
                    <div
                      className="invoice-amount"
                      style={{
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'flex-end',
                        gap: '0.25rem',
                      }}
                    >
                      {month.totalPastAmount !== undefined ? (
                        <div style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                          {t('monthlyRevenue.actualAmount')}:{' '}
                          <strong style={{ color: 'var(--color-success)' }}>
                            {month.totalPastAmount.toFixed(2)} €
                          </strong>
                          <span
                            style={{ fontSize: '0.9rem', color: 'var(--color-text-secondary)' }}
                          >
                            {t('monthlyRevenue.forecast')}:{' '}
                            <strong style={{ color: 'var(--color-warning)', fontSize: '0.85rem' }}>
                              {month.total.toFixed(2)} €
                            </strong>
                          </span>
                        </div>
                      ) : (
                        <strong>{month.total.toFixed(2)} €</strong>
                      )}
                    </div>
                  </div>

                  <div style={{ borderTop: '1px solid var(--color-border)', paddingTop: '1rem' }}>
                    <div style={{ display: 'grid', gap: '0.5rem' }}>
                      {month.patients.map((patient, idx) => {
                        const isClickable = patient.patientId != null;
                        return (
                          <div
                            key={patient.patientId ?? idx}
                            className={`monthly-revenue-patient-row${isClickable ? ' monthly-revenue-patient-row--clickable' : ''}`}
                            role={isClickable ? 'button' : undefined}
                            tabIndex={isClickable ? 0 : undefined}
                            onClick={
                              isClickable ? () => setDetailPatientId(patient.patientId!) : undefined
                            }
                            onKeyDown={
                              isClickable
                                ? e => {
                                    if (e.key === 'Enter' || e.key === ' ') {
                                      e.preventDefault();
                                      setDetailPatientId(patient.patientId!);
                                    }
                                  }
                                : undefined
                            }
                          >
                            <div
                              style={{
                                display: 'flex',
                                justifyContent: 'space-between',
                                alignItems: 'center',
                                flexWrap: 'wrap',
                                gap: '0.5rem',
                              }}
                            >
                              <strong
                                className={
                                  isClickable ? 'monthly-revenue-patient-row__name' : undefined
                                }
                              >
                                {patient.patientName}
                              </strong>
                              <div
                                style={{
                                  display: 'flex',
                                  gap: '1rem',
                                  fontSize: '0.9rem',
                                  color: 'var(--color-text-secondary)',
                                }}
                              >
                                <span>
                                  {patient.totalAppointments} {t('monthlyRevenue.appointments')}
                                </span>
                                <strong style={{ color: 'var(--color-text)', fontSize: '1rem' }}>
                                  {patient.totalAmount.toFixed(2)} €
                                </strong>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}

      <PatientDetailModal
        patientId={detailPatientId}
        isOpen={detailPatientId != null}
        onClose={() => setDetailPatientId(null)}
        onOpenFullProfile={onViewPatient}
      />
    </div>
  );
};

export default MonthlyRevenueView;
