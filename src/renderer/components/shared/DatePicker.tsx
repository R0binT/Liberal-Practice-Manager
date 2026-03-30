import TextField from '@mui/material/TextField';
import type { Locale } from 'date-fns';
import { fr } from 'date-fns/locale/fr';
import React from 'react';
import DatePicker, { registerLocale } from 'react-datepicker';
import { useTranslation } from 'react-i18next';
import 'react-datepicker/dist/react-datepicker.css';

try {
  registerLocale('fr', fr as Locale);
} catch {
  // Already registered
}

interface DatePickerTextFieldProps extends Omit<
  React.InputHTMLAttributes<HTMLInputElement>,
  'color'
> {
  label?: string;
  error?: string;
  required?: boolean;
}

const DatePickerTextField = React.forwardRef<HTMLInputElement, DatePickerTextFieldProps>(
  ({ label, error, required, ...props }, ref) => (
    <TextField
      inputRef={ref}
      {...props}
      fullWidth
      size="small"
      variant="outlined"
      margin="none"
      label={label}
      error={Boolean(error)}
      helperText={error}
      required={required}
    />
  )
);
DatePickerTextField.displayName = 'DatePickerTextField';

interface DatePickerProps {
  id: string;
  name: string;
  label?: string;
  value: string;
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
  const dateValue = value ? new Date(`${value}T00:00:00`) : null;
  const isValidDate = dateValue && !isNaN(dateValue.getTime());

  const handleDateChange = (date: Date | null) => {
    const dateString = date
      ? `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
      : '';
    const syntheticEvent = {
      target: {
        name,
        value: dateString,
      },
    } as React.ChangeEvent<HTMLInputElement>;
    onChange(syntheticEvent);
  };

  return (
    <div className="datetime-picker-wrapper">
      <DatePicker
        id={id}
        selected={isValidDate ? dateValue : null}
        onChange={handleDateChange}
        dateFormat="dd/MM/yyyy"
        locale="fr"
        placeholderText={placeholder ?? t('common.selectDate')}
        required={required}
        popperPlacement="bottom-start"
        showYearDropdown
        showMonthDropdown
        dropdownMode="select"
        yearDropdownItemNumber={100}
        scrollableYearDropdown
        customInput={
          <DatePickerTextField id={id} label={label} error={error} required={required} />
        }
      />
    </div>
  );
};
