import React from 'react';

import { FORM_GROUP } from '@/lib/layout-classes';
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
    <div className={cn(FORM_GROUP, className)}>
      <label>
        {label} {required && '*'}
      </label>
      {children}
    </div>
  );
};
