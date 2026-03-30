import Checkbox from '@mui/material/Checkbox';
import FormControlLabel from '@mui/material/FormControlLabel';
import Typography from '@mui/material/Typography';
import React from 'react';
import { useTranslation } from 'react-i18next';

interface ConsentCheckboxProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  consentDate?: string;
  disabled?: boolean;
}

const ConsentCheckbox: React.FC<ConsentCheckboxProps> = ({
  checked,
  onChange,
  consentDate,
  disabled = false,
}) => {
  const { t } = useTranslation();

  return (
    <div className="consent-checkbox-container mt-4">
      <FormControlLabel
        control={
          <Checkbox
            checked={checked}
            onChange={e => onChange(e.target.checked)}
            disabled={disabled}
            size="small"
          />
        }
        label={t('gdpr.consent.label')}
        sx={{
          alignItems: 'flex-start',
          mr: 0,
          '& .MuiFormControlLabel-label': {
            fontSize: '0.875rem',
            lineHeight: 1.4,
          },
        }}
      />
      {consentDate !== undefined && consentDate !== '' ? (
        <Typography
          variant="caption"
          color="text.secondary"
          sx={{ display: 'block', ml: 4, mt: 0.5 }}
        >
          {t('gdpr.consent.givenOn', { date: new Date(consentDate).toLocaleDateString() })}
        </Typography>
      ) : null}
    </div>
  );
};

export default ConsentCheckbox;
