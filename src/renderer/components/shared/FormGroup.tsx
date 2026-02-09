import React from 'react';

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
    <div className={`form-group ${className}`}>
      <label>
        {label} {required && '*'}
      </label>
      {children}
    </div>
  );
};
