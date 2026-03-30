import React from 'react';

import {
  FORM_CONTROL,
  FORM_CONTROL_INVALID,
  FORM_ERROR_TEXT,
  FORM_GROUP,
} from '@/lib/layout-classes';
import { cn } from '@/lib/utils';

interface FormInputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  required?: boolean;
  error?: string;
}

export const FormInput: React.FC<FormInputProps> = ({
  label,
  required = false,
  error,
  className = '',
  ...props
}) => {
  const inputId = props.id || props.name;

  return (
    <div className={cn(FORM_GROUP, className)}>
      {label && (
        <label htmlFor={inputId}>
          {label} {required && '*'}
        </label>
      )}
      <input
        {...props}
        id={inputId}
        className={cn(FORM_CONTROL, error && FORM_CONTROL_INVALID)}
        aria-invalid={error ? 'true' : undefined}
        aria-describedby={error ? `${inputId}-error` : undefined}
      />
      {error && (
        <span id={`${inputId}-error`} className={FORM_ERROR_TEXT}>
          {error}
        </span>
      )}
    </div>
  );
};
