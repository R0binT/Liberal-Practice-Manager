import type { Locale } from 'date-fns';
import { fr } from 'date-fns/locale/fr';
import React from 'react';
import DatePicker, { registerLocale } from 'react-datepicker';
import { useTranslation } from 'react-i18next';
import 'react-datepicker/dist/react-datepicker.css';

import { FORM_ERROR_TEXT, FORM_GROUP } from '@/lib/layout-classes';

// Register French locale (only register once, but safe to call multiple times)
try {
  registerLocale('fr', fr as Locale);
} catch {
  // Already registered
}

interface DatePickerProps {
  id: string;
  name: string;
  label?: string;
  value: string; // YYYY-MM-DD format (HTML date input format)
  onChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
  required?: boolean;
  error?: string;
  placeholder?: string;
}

export const DatePickerComponent: React.FC<DatePickerProps> = ({
  id,
  name,
  label,
  value,
  onChange,
  required = false,
  error,
  placeholder,
}) => {
  const { t } = useTranslation();
  // Convert YYYY-MM-DD string to Date object
  const dateValue = value ? new Date(value + 'T00:00:00') : null;
  const isValidDate = dateValue && !isNaN(dateValue.getTime());

  const handleDateChange = (date: Date | null) => {
    // Convert Date to YYYY-MM-DD format
    const dateString = date
      ? `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
      : '';

    // Create a synthetic event with the date value
    const syntheticEvent = {
      target: {
        name: name,
        value: dateString,
      },
    } as React.ChangeEvent<HTMLInputElement>;
    onChange(syntheticEvent);
  };

  const content = (
    <div className="datetime-picker-wrapper">
      <DatePicker
        id={id}
        selected={isValidDate ? dateValue : null}
        onChange={handleDateChange}
        dateFormat="dd/MM/yyyy"
        locale="fr"
        className={`datetime-picker-input ${error ? 'error' : ''}`}
        placeholderText={placeholder ?? t('common.selectDate')}
        required={required}
        popperPlacement="bottom-start"
        showYearDropdown
        showMonthDropdown
        dropdownMode="select"
        yearDropdownItemNumber={100}
        scrollableYearDropdown
      />
    </div>
  );

  if (label) {
    return (
      <div className={FORM_GROUP}>
        <label htmlFor={id}>
          {label} {required && '*'}
        </label>
        {content}
        {error && (
          <span id={`${id}-error`} className={FORM_ERROR_TEXT}>
            {error}
          </span>
        )}
      </div>
    );
  }

  return content;
};
