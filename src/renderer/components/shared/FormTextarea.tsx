import React from 'react';

import {
  FORM_CONTROL,
  FORM_CONTROL_INVALID,
  FORM_ERROR_TEXT,
  FORM_GROUP,
} from '@/lib/layout-classes';
import { cn } from '@/lib/utils';

interface FormTextareaProps extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  label?: string;
  required?: boolean;
  error?: string;
}

export const FormTextarea: React.FC<FormTextareaProps> = ({
  label,
  required = false,
  error,
  className = '',
  ...props
}) => {
  const textareaId = props.id || props.name;

  return (
    <div className={cn(FORM_GROUP, className)}>
      {label && (
        <label htmlFor={textareaId}>
          {label} {required && '*'}
        </label>
      )}
      <textarea
        {...props}
        id={textareaId}
        className={cn(FORM_CONTROL, error && FORM_CONTROL_INVALID)}
        aria-invalid={error ? 'true' : undefined}
        aria-describedby={error ? `${textareaId}-error` : undefined}
      />
      {error && (
        <span id={`${textareaId}-error`} className={FORM_ERROR_TEXT}>
          {error}
        </span>
      )}
    </div>
  );
};
