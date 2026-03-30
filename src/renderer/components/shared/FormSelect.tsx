import Box from '@mui/material/Box';
import TextField from '@mui/material/TextField';
import * as React from 'react';

import { FORM_GROUP } from '@/lib/layout-classes';
import { cn } from '@/lib/utils';

export interface FormSelectProps {
  label?: string;
  required?: boolean;
  error?: string;
  options: ReadonlyArray<{ readonly value: string | number; readonly label: string }>;
  placeholder?: string;
  className?: string;
  id?: string;
  name?: string;
  value?: string | number | readonly string[];
  defaultValue?: string | number | readonly string[];
  disabled?: boolean;
  autoFocus?: boolean;
  onChange?: React.ChangeEventHandler<HTMLSelectElement>;
  onBlur?: React.FocusEventHandler<HTMLSelectElement>;
  'aria-label'?: string;
  'aria-describedby'?: string;
}

export const FormSelect: React.FC<FormSelectProps> = ({
  label,
  required = false,
  error,
  options,
  placeholder,
  className = '',
  id,
  name,
  value,
  defaultValue,
  onChange,
  onBlur,
  disabled,
  autoFocus,
  'aria-label': ariaLabel,
  'aria-describedby': ariaDescribedBy,
}) => {
  const selectId = id ?? name;
  return (
    <Box className={cn(FORM_GROUP, className)}>
      <TextField
        id={selectId ?? undefined}
        name={name}
        value={value}
        defaultValue={defaultValue}
        onChange={onChange as React.ChangeEventHandler<HTMLInputElement> | undefined}
        onBlur={onBlur as React.FocusEventHandler<HTMLInputElement> | undefined}
        disabled={disabled}
        autoFocus={autoFocus}
        select
        label={label}
        required={required}
        error={Boolean(error)}
        helperText={error}
        fullWidth
        variant="outlined"
        margin="none"
        size="medium"
        SelectProps={{
          native: true,
          inputProps: {
            'aria-label': ariaLabel,
            'aria-describedby': ariaDescribedBy,
          },
        }}
      >
        {placeholder ? <option value="">{placeholder}</option> : null}
        {options.map(option => (
          <option key={String(option.value)} value={option.value}>
            {option.label}
          </option>
        ))}
      </TextField>
    </Box>
  );
};
