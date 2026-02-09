import React from 'react';

type ButtonVariant = 'primary' | 'secondary' | 'success' | 'danger';
type ButtonSize = 'small' | 'medium' | 'large';

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  children: React.ReactNode;
}

export const Button: React.FC<ButtonProps> = ({
  variant = 'primary',
  size = 'medium',
  className = '',
  children,
  ...props
}) => {
  const sizeClass = size === 'small' ? 'btn-small' : '';
  const variantClass = `btn-${variant}`;

  return (
    <button {...props} className={`btn ${variantClass} ${sizeClass} ${className}`.trim()}>
      {children}
    </button>
  );
};
