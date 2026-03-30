import React from 'react';
import { useTranslation } from 'react-i18next';

import { cn } from '@/lib/utils';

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
      <label
        className={cn(
          'flex items-start gap-2 text-sm leading-snug',
          disabled ? 'cursor-default' : 'cursor-pointer'
        )}
      >
        <input
          type="checkbox"
          checked={checked}
          onChange={e => onChange(e.target.checked)}
          disabled={disabled}
          className="mt-0.5 shrink-0"
        />
        <span>{t('gdpr.consent.label')}</span>
      </label>
      {consentDate !== undefined && consentDate !== '' ? (
        <small className="ml-6 mt-1 block text-muted">
          {t('gdpr.consent.givenOn', { date: new Date(consentDate).toLocaleDateString() })}
        </small>
      ) : null}
    </div>
  );
};

export default ConsentCheckbox;
