import * as React from 'react';

import { Button as UiButton } from '@/components/ui/button';
import { cn } from '@/lib/utils';

type ButtonVariant = 'primary' | 'secondary' | 'success' | 'danger' | 'sidebarLock';
type ButtonSize = 'small' | 'medium' | 'large' | 'icon';

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  children: React.ReactNode;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  (
    { variant = 'primary', size = 'medium', className = '', children, type = 'button', ...props },
    ref
  ): React.ReactElement => {
    if (variant === 'sidebarLock') {
      return (
        <button ref={ref} type={type} className={cn('sidebar-lock-btn', className)} {...props}>
          {children}
        </button>
      );
    }

    const uiSize =
      size === 'small' ? 'sm' : size === 'large' ? 'lg' : size === 'icon' ? 'icon' : 'default';
    const uiVariant: 'default' | 'secondary' | 'destructive' =
      variant === 'secondary' ? 'secondary' : variant === 'danger' ? 'destructive' : 'default';

    return (
      <UiButton
        ref={ref}
        type={type}
        variant={uiVariant}
        size={uiSize}
        className={cn(
          variant === 'success' &&
            'border-transparent bg-[var(--color-success)] text-white shadow-sm hover:opacity-90',
          className
        )}
        {...props}
      >
        {children}
      </UiButton>
    );
  }
);
Button.displayName = 'Button';
