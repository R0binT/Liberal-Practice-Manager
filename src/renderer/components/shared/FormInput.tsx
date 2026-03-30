import React from 'react';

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
    <div className={cn('form-group', className)}>
      {label && (
        <label htmlFor={inputId}>
          {label} {required && '*'}
        </label>
      )}
      <input
        {...props}
        id={inputId}
        className={error ? 'error' : ''}
        aria-invalid={error ? 'true' : undefined}
        aria-describedby={error ? `${inputId}-error` : undefined}
      />
      {error && (
        <span id={`${inputId}-error`} className="form-error">
          {error}
        </span>
      )}
    </div>
  );
};
