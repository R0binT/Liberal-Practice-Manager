import React from 'react';

export type EmptyStateVariant = 'panel' | 'inline';

export interface EmptyStateProps {
  readonly title?: string;
  readonly description?: React.ReactNode;
  readonly variant?: EmptyStateVariant;
  readonly className?: string;
  readonly children?: React.ReactNode;
}

/**
 * Consistent empty / zero-data UI (card panel or compact inline).
 */
export const EmptyState = ({
  title,
  description,
  variant = 'panel',
  className = '',
  children,
}: EmptyStateProps): React.JSX.Element => {
  const rootClass =
    variant === 'inline'
      ? `empty-state-panel empty-state-panel--inline ${className}`.trim()
      : `empty-state-panel ${className}`.trim();

  return (
    <div className={rootClass} role="status">
      {title != null && title !== '' ? <h3 className="empty-state-panel__title">{title}</h3> : null}
      {description != null && !(typeof description === 'string' && description === '') ? (
        <div className="empty-state-panel__description">{description}</div>
      ) : null}
      {children !== undefined ? children : null}
    </div>
  );
};
