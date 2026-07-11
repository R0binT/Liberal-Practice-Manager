import TextField from '@mui/material/TextField';
import { fr } from 'date-fns/locale/fr';
import React from 'react';
import DatePicker, { registerLocale } from 'react-datepicker';
import { useTranslation } from 'react-i18next';
import 'react-datepicker/dist/react-datepicker.css';

registerLocale('fr', fr as Parameters<typeof registerLocale>[1]);

interface DateTimePickerTextFieldProps extends Omit<
  React.InputHTMLAttributes<HTMLInputElement>,
  'color'
> {
  label?: string;
  error?: string;
  required?: boolean;
}

const DateTimePickerTextField = React.forwardRef<HTMLInputElement, DateTimePickerTextFieldProps>(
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
DateTimePickerTextField.displayName = 'DateTimePickerTextField';

interface DateTimePickerProps {
  id: string;
  name: string;
  label: string;
  value: string;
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
  const dateValue = value ? new Date(value) : null;
  const isValidDate = dateValue && !isNaN(dateValue.getTime());

  const handleDateChange = (date: Date | null) => {
    const syntheticEvent = {
      target: {
        name,
        value: date ? date.toISOString() : '',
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
        showTimeSelect
        timeFormat="HH:mm"
        timeIntervals={15}
        dateFormat="dd/MM/yyyy HH:mm"
        locale="fr"
        placeholderText={t('common.selectDateAndTime')}
        required={required}
        timeCaption={t('common.time')}
        popperPlacement="bottom-start"
        portalId="datepicker-portal"
        customInput={
          <DateTimePickerTextField id={id} label={label} error={error} required={required} />
        }
      />
    </div>
  );
};
