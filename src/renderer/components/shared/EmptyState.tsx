import React from 'react';

import { cn } from '@/lib/utils';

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
  return (
    <div
      className={cn(
        'empty-state-panel',
        variant === 'inline' && 'empty-state-panel--inline',
        className
      )}
      role="status"
    >
      {title != null && title !== '' ? <h3 className="empty-state-panel__title">{title}</h3> : null}
      {description != null && !(typeof description === 'string' && description === '') ? (
        <div className="empty-state-panel__description">{description}</div>
      ) : null}
      {children !== undefined ? children : null}
    </div>
  );
};
