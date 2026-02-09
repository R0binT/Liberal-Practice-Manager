import React from 'react';

type BadgeVariant = 'paid' | 'unpaid' | 'billed' | 'payment-method' | 'invoice' | 'default';

interface BadgeProps {
  children: React.ReactNode;
  variant?: BadgeVariant;
  className?: string;
}

export const Badge: React.FC<BadgeProps> = ({ children, variant = 'default', className = '' }) => {
  const getClassName = () => {
    switch (variant) {
      case 'paid':
        return 'payment-status-badge paid';
      case 'unpaid':
        return 'payment-status-badge unpaid';
      case 'billed':
        return 'billed-badge';
      case 'payment-method':
        return 'payment-method-badge';
      case 'invoice':
        return 'invoice-badge';
      default:
        return '';
    }
  };

  return <span className={`${getClassName()} ${className}`}>{children}</span>;
};
