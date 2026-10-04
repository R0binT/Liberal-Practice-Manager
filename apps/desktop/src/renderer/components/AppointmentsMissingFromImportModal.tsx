import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Typography from '@mui/material/Typography';
import React, { useState, useEffect, useMemo } from 'react';
import { useTranslation } from 'react-i18next';

import type { MissingAppointmentFromImport } from '../../shared/types';

import { Modal } from './shared';

type Choice = 'keep' | 'delete';

export type MissingAppointmentDecision = {
  readonly idsToDelete: readonly number[];
  readonly idsToKeep: readonly number[];
};

interface AppointmentsMissingFromImportModalProps {
  isOpen: boolean;
  appointments: MissingAppointmentFromImport[];
  onConfirm: (decision: MissingAppointmentDecision) => void | Promise<void>;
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
  const idsToKeep = useMemo(
    () => appointments.filter(a => (choices[a.id] ?? 'keep') === 'keep').map(a => a.id),
    [appointments, choices]
  );
  const deleteCount = idsToDelete.length;

  const setChoice = (id: number, choice: Choice) => {
    setChoices(prev => ({ ...prev, [id]: choice }));
  };

  const handleValidate = async () => {
    setIsApplying(true);
    try {
      await Promise.resolve(onConfirm({ idsToDelete, idsToKeep }));
    } finally {
      setIsApplying(false);
    }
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
      <Typography component="p" variant="body2" sx={{ mb: 2 }}>
        {t('settings.import.missingAppointments.message')}
      </Typography>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>
        {t('settings.import.missingAppointments.validateHint')}
      </Typography>
      <Box
        component="ul"
        sx={{
          listStyle: 'none',
          p: 0,
          m: 0,
          maxHeight: 320,
          overflowY: 'auto',
          border: '1px solid',
          borderColor: 'divider',
          borderRadius: 1,
          bgcolor: 'action.hover',
        }}
      >
        {appointments.map(apt => {
          const choice = choices[apt.id] ?? 'keep';
          const isKeep = choice === 'keep';
          return (
            <Box
              component="li"
              key={apt.id}
              sx={{
                py: 0.75,
                px: 1.5,
                borderBottom: '1px solid',
                borderColor: 'divider',
                borderLeft: '4px solid',
                borderLeftColor: isKeep ? 'success.main' : 'error.main',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
                gap: 1,
              }}
            >
              <Box
                sx={{
                  flex: 1,
                  minWidth: 0,
                  display: 'flex',
                  alignItems: 'center',
                  gap: 1,
                  flexWrap: 'wrap',
                }}
              >
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
                  <Typography component="span" sx={{ fontWeight: 500 }}>
                    {apt.patient.firstName} {apt.patient.lastName}
                  </Typography>
                  <Typography component="span" variant="body2" color="text.secondary">
                    {formatDate(apt.date)} · {apt.duration} min · {apt.price} €
                  </Typography>
                </Box>
                <Box
                  component="span"
                  sx={{
                    fontSize: '0.75rem',
                    fontWeight: 600,
                    py: 0.25,
                    px: 0.75,
                    borderRadius: 1,
                    bgcolor: isKeep ? 'success.main' : 'error.main',
                    color: 'common.white',
                  }}
                >
                  {isKeep
                    ? t('settings.import.missingAppointments.choiceKeep')
                    : t('settings.import.missingAppointments.choiceDelete')}
                </Box>
              </Box>
              <Box sx={{ display: 'flex', gap: 0.5, flexShrink: 0 }}>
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
              </Box>
            </Box>
          );
        })}
      </Box>
    </Modal>
  );
};

export default AppointmentsMissingFromImportModal;
