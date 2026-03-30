import React from 'react';

import {
  EMPTY_STATE_DESCRIPTION,
  EMPTY_STATE_PANEL,
  EMPTY_STATE_PANEL_INLINE,
  EMPTY_STATE_TITLE,
} from '@/lib/layout-classes';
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
      className={cn(EMPTY_STATE_PANEL, variant === 'inline' && EMPTY_STATE_PANEL_INLINE, className)}
      role="status"
    >
      {title != null && title !== '' ? <h3 className={EMPTY_STATE_TITLE}>{title}</h3> : null}
      {description != null && !(typeof description === 'string' && description === '') ? (
        <div className={EMPTY_STATE_DESCRIPTION}>{description}</div>
      ) : null}
      {children !== undefined ? children : null}
    </div>
  );
};
