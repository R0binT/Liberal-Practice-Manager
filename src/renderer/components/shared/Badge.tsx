import Chip from '@mui/material/Chip';
import React from 'react';

type BadgeVariant = 'paid' | 'unpaid' | 'billed' | 'payment-method' | 'invoice' | 'default';

interface BadgeProps {
  children: React.ReactNode;
  variant?: BadgeVariant;
  className?: string;
}

export const Badge: React.FC<BadgeProps> = ({ children, variant = 'default', className = '' }) => {
  const chipProps = (): {
    readonly color: 'success' | 'error' | 'default' | 'info' | 'primary';
    readonly variant: 'filled' | 'outlined';
  } => {
    switch (variant) {
      case 'paid':
        return { color: 'success', variant: 'filled' };
      case 'unpaid':
        return { color: 'error', variant: 'filled' };
      case 'billed':
        return { color: 'primary', variant: 'outlined' };
      case 'payment-method':
        return { color: 'info', variant: 'filled' };
      case 'invoice':
        return { color: 'primary', variant: 'filled' };
      default:
        return { color: 'default', variant: 'outlined' };
    }
  };

  const { color, variant: chipVariant } = chipProps();

  return (
    <Chip
      label={children}
      color={color}
      variant={chipVariant}
      size="small"
      className={className}
      sx={{
        fontWeight: 600,
        fontSize: '0.8rem',
        height: 'auto',
        py: 0.25,
        '& .MuiChip-label': { px: 1.5 },
      }}
    />
  );
};
