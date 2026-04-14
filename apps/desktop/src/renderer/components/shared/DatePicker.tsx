import TextField from '@mui/material/TextField';
import type { TextFieldProps } from '@mui/material/TextField';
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
  'color' | 'size'
> {
  label?: string;
  error?: string;
  required?: boolean;
  InputProps?: TextFieldProps['InputProps'];
  sx?: TextFieldProps['sx'];
  fullWidth?: boolean;
  /** Hide MUI notch label (use an external `<label>` + `aria-label`). */
  hiddenLabel?: boolean;
  /** Required when `hiddenLabel` is true (and no visible `label`). */
  inputAriaLabel?: string;
}

const DatePickerTextField = React.forwardRef<HTMLInputElement, DatePickerTextFieldProps>(
  (
    {
      label,
      error,
      required,
      InputProps,
      sx,
      fullWidth = true,
      hiddenLabel = false,
      inputAriaLabel,
      ...props
    },
    ref
  ) => {
    const aria = hiddenLabel ? (inputAriaLabel ?? label ?? 'Date') : undefined;
    const mergedInputProps: TextFieldProps['InputProps'] = {
      ...InputProps,
      inputProps: {
        ...InputProps?.inputProps,
        ...(aria != null ? { 'aria-label': aria } : {}),
      },
    };
    return (
      <TextField
        inputRef={ref}
        {...props}
        sx={sx}
        InputProps={mergedInputProps}
        fullWidth={fullWidth}
        size="small"
        variant="outlined"
        margin="none"
        label={hiddenLabel ? undefined : label}
        hiddenLabel={hiddenLabel}
        error={Boolean(error)}
        helperText={error}
        required={required}
      />
    );
  }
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
  InputProps?: TextFieldProps['InputProps'];
  sx?: TextFieldProps['sx'];
  fullWidth?: boolean;
  hiddenLabel?: boolean;
  /** Accessibility name when `hiddenLabel` is used without a visible MUI label. */
  ariaLabel?: string;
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
  InputProps,
  sx,
  fullWidth = true,
  hiddenLabel = false,
  ariaLabel,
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
          <DatePickerTextField
            id={id}
            label={label}
            error={error}
            required={required}
            InputProps={InputProps}
            sx={sx}
            fullWidth={fullWidth}
            hiddenLabel={hiddenLabel}
            inputAriaLabel={ariaLabel ?? label}
          />
        }
      />
    </div>
  );
};
