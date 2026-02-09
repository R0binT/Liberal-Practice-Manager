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
    <div className="consent-checkbox-container" style={{ marginTop: '1rem' }}>
      <label
        style={{
          display: 'flex',
          alignItems: 'flex-start',
          gap: '0.5rem',
          cursor: disabled ? 'default' : 'pointer',
          fontSize: '0.9rem',
          lineHeight: '1.4',
        }}
      >
        <input
          type="checkbox"
          checked={checked}
          onChange={e => onChange(e.target.checked)}
          disabled={disabled}
          style={{ marginTop: '0.2rem', flexShrink: 0 }}
        />
        <span>
          {t('gdpr.consent.label')}
        </span>
      </label>
      {consentDate && (
        <small
          style={{
            display: 'block',
            marginTop: '0.3rem',
            marginLeft: '1.5rem',
            color: 'var(--text-secondary, #666)',
          }}
        >
          {t('gdpr.consent.givenOn', { date: new Date(consentDate).toLocaleDateString() })}
        </small>
      )}
    </div>
  );
};

export default ConsentCheckbox;
