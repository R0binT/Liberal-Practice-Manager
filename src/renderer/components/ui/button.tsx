import MuiButton, { type ButtonProps as MuiButtonProps } from '@mui/material/Button';
import * as React from 'react';

import { cn } from '@/lib/utils';

export type ButtonVariant =
  | 'default'
  | 'secondary'
  | 'destructive'
  | 'outline'
  | 'ghost'
  | 'link'
  | 'success';

export type ButtonSize = 'default' | 'sm' | 'lg' | 'icon';

export interface ButtonProps extends Omit<MuiButtonProps, 'variant' | 'size' | 'color'> {
  readonly variant?: ButtonVariant;
  readonly size?: ButtonSize;
}

const mapToMui = (
  variant: ButtonVariant | undefined
): {
  readonly muiVariant: 'contained' | 'outlined' | 'text';
  readonly color: MuiButtonProps['color'];
} => {
  switch (variant) {
    case 'secondary':
      return { muiVariant: 'outlined', color: 'secondary' };
    case 'destructive':
      return { muiVariant: 'contained', color: 'error' };
    case 'outline':
      return { muiVariant: 'outlined', color: 'inherit' };
    case 'ghost':
      return { muiVariant: 'text', color: 'inherit' };
    case 'link':
      return { muiVariant: 'text', color: 'primary' };
    case 'success':
      return { muiVariant: 'contained', color: 'success' };
    case 'default':
    default:
      return { muiVariant: 'contained', color: 'primary' };
  }
};

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant = 'default', size = 'default', ...props }, ref) => {
    const { muiVariant, color } = mapToMui(variant);
    const muiSize = size === 'sm' ? 'small' : size === 'lg' ? 'large' : 'medium';
    const isIcon = size === 'icon';

    return (
      <MuiButton
        ref={ref}
        variant={muiVariant}
        color={color}
        size={isIcon ? 'medium' : muiSize}
        className={cn(
          variant === 'link' && 'underline-offset-4 hover:underline',
          isIcon && 'min-h-10 min-w-10 p-0',
          className
        )}
        {...props}
      />
    );
  }
);
Button.displayName = 'Button';

export { Button };
