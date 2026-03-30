import Box from '@mui/material/Box';
import TextField from '@mui/material/TextField';
import * as React from 'react';

import { FORM_GROUP } from '@/lib/layout-classes';
import { cn } from '@/lib/utils';

interface FormTextareaProps extends Omit<
  React.TextareaHTMLAttributes<HTMLTextAreaElement>,
  'color'
> {
  label?: string;
  required?: boolean;
  error?: string;
}

export const FormTextarea = React.forwardRef<HTMLTextAreaElement, FormTextareaProps>(
  (
    {
      label,
      required = false,
      error,
      className = '',
      id,
      rows = 4,
      value,
      defaultValue,
      onChange,
      onBlur,
      onFocus,
      name,
      disabled,
      readOnly,
      placeholder,
      ...inputOnlyProps
    },
    ref
  ) => {
    const textareaId = id ?? name;
    return (
      <Box className={cn(FORM_GROUP, className)}>
        <TextField
          value={value}
          defaultValue={defaultValue}
          onChange={onChange}
          onBlur={onBlur}
          onFocus={onFocus}
          name={name}
          disabled={disabled}
          placeholder={placeholder}
          inputRef={ref}
          id={textareaId ?? undefined}
          label={label}
          required={required}
          error={Boolean(error)}
          helperText={error}
          fullWidth
          variant="outlined"
          margin="none"
          size="medium"
          multiline
          rows={rows}
          inputProps={{ ...inputOnlyProps, readOnly }}
        />
      </Box>
    );
  }
);
FormTextarea.displayName = 'FormTextarea';
