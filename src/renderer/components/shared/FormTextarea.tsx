import React from 'react';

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
    <div className={cn('form-group', className)}>
      {label && (
        <label htmlFor={textareaId}>
          {label} {required && '*'}
        </label>
      )}
      <textarea
        {...props}
        id={textareaId}
        className={error ? 'error' : ''}
        aria-invalid={error ? 'true' : undefined}
        aria-describedby={error ? `${textareaId}-error` : undefined}
      />
      {error && (
        <span id={`${textareaId}-error`} className="form-error">
          {error}
        </span>
      )}
    </div>
  );
};
