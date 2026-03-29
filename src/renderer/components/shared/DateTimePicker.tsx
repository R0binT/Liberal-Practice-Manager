import { fr } from 'date-fns/locale/fr';
import React from 'react';
import DatePicker, { registerLocale } from 'react-datepicker';
import { useTranslation } from 'react-i18next';
import 'react-datepicker/dist/react-datepicker.css';

// Register French locale (date-fns locale shape is compatible with react-datepicker)
registerLocale('fr', fr as Parameters<typeof registerLocale>[1]);

interface DateTimePickerProps {
  id: string;
  name: string;
  label: string;
  value: string; // ISO datetime string
  onChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
  required?: boolean;
  error?: string;
}

export const DateTimePicker: React.FC<DateTimePickerProps> = ({
  id,
  name,
  label,
  value,
  onChange,
  required = false,
  error,
}) => {
  const { t } = useTranslation();
  // Convert ISO string to Date object
  const dateValue = value ? new Date(value) : null;
  const isValidDate = dateValue && !isNaN(dateValue.getTime());

  const handleDateChange = (date: Date | null) => {
    // Create a synthetic event with the ISO value (or empty string if cleared)
    const syntheticEvent = {
      target: {
        name: name,
        value: date ? date.toISOString() : '',
      },
    } as React.ChangeEvent<HTMLInputElement>;
    onChange(syntheticEvent);
  };

  return (
    <div className="form-group">
      <label htmlFor={id}>
        {label} {required && '*'}
      </label>
      <div className="datetime-picker-wrapper">
        <DatePicker
          id={id}
          selected={isValidDate ? dateValue : null}
          onChange={handleDateChange}
          showTimeSelect
          timeFormat="HH:mm"
          timeIntervals={15}
          dateFormat="dd/MM/yyyy HH:mm"
          locale="fr"
          className={`datetime-picker-input ${error ? 'error' : ''}`}
          placeholderText={t('common.selectDateAndTime')}
          required={required}
          timeCaption={t('common.time')}
          popperPlacement="bottom-start"
        />
      </div>
      {error && (
        <span id={`${id}-error`} className="form-error">
          {error}
        </span>
      )}
    </div>
  );
};
