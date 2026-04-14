import Chip from '@mui/material/Chip';
import type { ChipProps } from '@mui/material/Chip';
import type { SxProps, Theme } from '@mui/material/styles';
import { useTheme } from '@mui/material/styles';
import React from 'react';

/** Unified status / meta chips used across lists, appointments, and invoices. */
export type BadgeVariant =
  | 'default'
  | 'paid'
  | 'unpaid'
  | 'cancelled'
  | 'billed'
  | 'payment-method'
  | 'invoice'
  | 'invoiceRef';

interface BadgeProps {
  readonly children: React.ReactNode;
  readonly variant?: BadgeVariant;
  readonly className?: string;
  readonly title?: string;
}

const baseLabelSx: SxProps<Theme> = {
  fontWeight: 600,
  fontSize: '0.8rem',
  height: 'auto',
  py: 0.25,
  '& .MuiChip-label': { px: 1.5 },
};

export const Badge: React.FC<BadgeProps> = ({
  children,
  variant = 'default',
  className = '',
  title,
}) => {
  const theme = useTheme();
  let color: ChipProps['color'] = 'default';
  let chipVariant: ChipProps['variant'] = 'outlined';
  let extraSx: SxProps<Theme> = {};
  switch (variant) {
    case 'paid':
      color = 'success';
      chipVariant = 'filled';
      break;
    case 'unpaid':
    case 'cancelled':
      color = 'error';
      chipVariant = 'filled';
      break;
    case 'billed':
      color = 'default';
      chipVariant = 'filled';
      extraSx = {
        bgcolor: theme.palette.grey[600],
        color: theme.palette.common.white,
        fontSize: '0.75rem',
        '& .MuiChip-label': { px: 1 },
      };
      break;
    case 'payment-method':
      color = 'info';
      chipVariant = 'filled';
      break;
    case 'invoice':
      color = 'primary';
      chipVariant = 'filled';
      break;
    case 'invoiceRef':
      color = 'default';
      chipVariant = 'outlined';
      extraSx = {
        fontSize: '0.75rem',
        fontWeight: 500,
        '& .MuiChip-label': { px: 1 },
      };
      break;
    default:
      break;
  }
  return (
    <Chip
      label={children}
      color={color}
      variant={chipVariant}
      size="small"
      className={className}
      title={title}
      sx={[baseLabelSx, extraSx]}
    />
  );
};
