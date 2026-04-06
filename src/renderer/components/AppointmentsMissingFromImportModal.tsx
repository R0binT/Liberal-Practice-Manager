import Button from '@mui/material/Button';
import React, { useState, useEffect, useMemo } from 'react';
import { useTranslation } from 'react-i18next';

import type { MissingAppointmentFromImport } from '../../shared/types';

import { Modal } from './shared';

type Choice = 'keep' | 'delete';

interface AppointmentsMissingFromImportModalProps {
  isOpen: boolean;
  appointments: MissingAppointmentFromImport[];
  onConfirm: (idsToDelete: number[]) => void | Promise<void>;
  onClose: () => void;
}

function formatDate(dateStr: string): string {
  try {
    const d = new Date(dateStr);
    return d.toLocaleDateString(undefined, {
      dateStyle: 'medium',
      timeStyle: 'short',
    });
  } catch {
    return dateStr;
  }
}

const AppointmentsMissingFromImportModal: React.FC<AppointmentsMissingFromImportModalProps> = ({
  isOpen,
  appointments,
  onConfirm,
  onClose,
}) => {
  const { t } = useTranslation();
  const [choices, setChoices] = useState<Record<number, Choice>>({});
  const [isApplying, setIsApplying] = useState(false);

  useEffect(() => {
    if (isOpen && appointments.length > 0) {
      const initial: Record<number, Choice> = {};
      appointments.forEach(a => {
        initial[a.id] = 'keep';
      });
      setChoices(initial);
      setIsApplying(false);
    }
  }, [isOpen, appointments]);

  const idsToDelete = useMemo(
    () => appointments.filter(a => choices[a.id] === 'delete').map(a => a.id),
    [appointments, choices]
  );
  const deleteCount = idsToDelete.length;

  const setChoice = (id: number, choice: Choice) => {
    setChoices(prev => ({ ...prev, [id]: choice }));
  };

  const handleValidate = async () => {
    if (deleteCount > 0) {
      setIsApplying(true);
      try {
        await Promise.resolve(onConfirm(idsToDelete));
      } finally {
        setIsApplying(false);
      }
      return;
    }
    onClose();
  };

  if (!isOpen || appointments.length === 0) {
    return null;
  }

  const handleDialogClose = () => {
    if (isApplying) {
      return;
    }
    onClose();
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={handleDialogClose}
      title={t('settings.import.missingAppointments.title')}
      maxWidth="560px"
      footer={
        <>
          <Button
            type="button"
            variant="outlined"
            color="secondary"
            onClick={onClose}
            disabled={isApplying}
          >
            {t('common.cancel')}
          </Button>
          <Button
            type="button"
            variant="contained"
            color={deleteCount > 0 ? 'error' : 'primary'}
            onClick={() => void handleValidate()}
            disabled={isApplying}
          >
            {deleteCount > 0
              ? t('settings.import.missingAppointments.validateDelete', { count: deleteCount })
              : t('settings.import.missingAppointments.done')}
          </Button>
        </>
      }
    >
      <p style={{ marginBottom: '1rem' }}>{t('settings.import.missingAppointments.message')}</p>
      <p style={{ marginBottom: '0.75rem', fontSize: '0.9rem', color: 'var(--text-secondary)' }}>
        {t('settings.import.missingAppointments.validateHint')}
      </p>
      <ul
        style={{
          listStyle: 'none',
          padding: 0,
          margin: 0,
          maxHeight: '320px',
          overflowY: 'auto',
          border: '1px solid var(--border-color)',
          borderRadius: 'var(--radius-sm)',
          backgroundColor: 'var(--bg-secondary)',
        }}
      >
        {appointments.map(apt => {
          const choice = choices[apt.id] ?? 'keep';
          const isKeep = choice === 'keep';
          return (
            <li
              key={apt.id}
              style={{
                padding: '0.6rem 0.75rem',
                borderBottom: '1px solid var(--border-color)',
                borderLeft: `4px solid ${isKeep ? 'var(--color-success, #22c55e)' : 'var(--color-danger, #ef4444)'}`,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
                gap: '0.5rem',
              }}
            >
              <span
                style={{
                  flex: '1',
                  minWidth: 0,
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.5rem',
                  flexWrap: 'wrap',
                }}
              >
                <span>
                  <span style={{ fontWeight: 500 }}>
                    {apt.patient.firstName} {apt.patient.lastName}
                  </span>
                  <span
                    style={{
                      color: 'var(--text-secondary)',
                      fontSize: '0.9rem',
                      marginLeft: '0.5rem',
                    }}
                  >
                    {formatDate(apt.date)} · {apt.duration} min · {apt.price} €
                  </span>
                </span>
                <span
                  style={{
                    fontSize: '0.75rem',
                    fontWeight: 600,
                    padding: '0.2rem 0.5rem',
                    borderRadius: 'var(--radius-sm)',
                    backgroundColor: isKeep
                      ? 'var(--color-success, #22c55e)'
                      : 'var(--color-danger, #ef4444)',
                    color: 'white',
                  }}
                >
                  {isKeep
                    ? t('settings.import.missingAppointments.choiceKeep')
                    : t('settings.import.missingAppointments.choiceDelete')}
                </span>
              </span>
              <span style={{ display: 'flex', gap: '0.5rem', flexShrink: 0 }}>
                <Button
                  type="button"
                  variant={choice === 'keep' ? 'contained' : 'outlined'}
                  color={choice === 'keep' ? 'primary' : 'secondary'}
                  onClick={() => setChoice(apt.id, 'keep')}
                  disabled={isApplying}
                  sx={{ fontSize: '0.85rem', py: 0.5, px: 0.75 }}
                >
                  {t('settings.import.missingAppointments.keep')}
                </Button>
                <Button
                  type="button"
                  variant={choice === 'delete' ? 'contained' : 'outlined'}
                  color={choice === 'delete' ? 'error' : 'secondary'}
                  onClick={() => setChoice(apt.id, 'delete')}
                  disabled={isApplying}
                  sx={{ fontSize: '0.85rem', py: 0.5, px: 0.75 }}
                >
                  {t('settings.import.missingAppointments.delete')}
                </Button>
              </span>
            </li>
          );
        })}
      </ul>
    </Modal>
  );
};

export default AppointmentsMissingFromImportModal;
