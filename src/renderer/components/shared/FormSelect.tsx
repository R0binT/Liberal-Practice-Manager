import React from 'react';

import {
  FORM_CONTROL,
  FORM_CONTROL_INVALID,
  FORM_ERROR_TEXT,
  FORM_GROUP,
} from '@/lib/layout-classes';
import { cn } from '@/lib/utils';

interface FormSelectProps extends React.SelectHTMLAttributes<HTMLSelectElement> {
  label?: string;
  required?: boolean;
  error?: string;
  options: Array<{ value: string | number; label: string }>;
  placeholder?: string;
}

export const FormSelect: React.FC<FormSelectProps> = ({
  label,
  required = false,
  error,
  options,
  placeholder,
  className = '',
  ...props
}) => {
  const selectId = props.id || props.name;

  return (
    <div className={cn(FORM_GROUP, className)}>
      {label && (
        <label htmlFor={selectId}>
          {label} {required && '*'}
        </label>
      )}
      <select
        {...props}
        id={selectId}
        className={cn(FORM_CONTROL, error && FORM_CONTROL_INVALID)}
        aria-invalid={error ? 'true' : undefined}
        aria-describedby={error ? `${selectId}-error` : undefined}
      >
        {placeholder && <option value="">{placeholder}</option>}
        {options.map(option => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
      {error && (
        <span id={`${selectId}-error`} className={FORM_ERROR_TEXT}>
          {error}
        </span>
      )}
    </div>
  );
};
