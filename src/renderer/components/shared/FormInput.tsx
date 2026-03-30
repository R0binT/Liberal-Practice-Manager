import Box from '@mui/material/Box';
import TextField from '@mui/material/TextField';
import * as React from 'react';

import { FORM_GROUP } from '@/lib/layout-classes';
import { cn } from '@/lib/utils';

interface FormInputProps extends Omit<
  React.InputHTMLAttributes<HTMLInputElement>,
  'color' | 'size'
> {
  label?: string;
  required?: boolean;
  error?: string;
}

export const FormInput = React.forwardRef<HTMLInputElement, FormInputProps>(
  ({ label, required = false, error, className = '', id, ...props }, ref) => {
    const inputId = id ?? props.name;
    return (
      <Box className={cn(FORM_GROUP, className)}>
        <TextField
          {...props}
          inputRef={ref}
          id={inputId ?? undefined}
          label={label}
          required={required}
          error={Boolean(error)}
          helperText={error}
          fullWidth
          variant="outlined"
          margin="none"
          size="medium"
        />
      </Box>
    );
  }
);
FormInput.displayName = 'FormInput';
