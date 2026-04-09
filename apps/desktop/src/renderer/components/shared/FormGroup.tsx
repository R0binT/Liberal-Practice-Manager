import FormLabel from '@mui/material/FormLabel';
import Stack from '@mui/material/Stack';
import React from 'react';

import { cn } from '@/lib/utils';

interface FormGroupProps {
  label: string;
  required?: boolean;
  children: React.ReactNode;
  className?: string;
}

export const FormGroup: React.FC<FormGroupProps> = ({
  label,
  required = false,
  children,
  className = '',
}) => {
  return (
    <Stack spacing={1} className={cn(className)} sx={{ mb: 2 }}>
      <FormLabel required={required} sx={{ fontWeight: 500, color: 'text.primary' }}>
        {label}
      </FormLabel>
      {children}
    </Stack>
  );
};
