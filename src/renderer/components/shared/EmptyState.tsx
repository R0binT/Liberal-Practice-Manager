import Paper from '@mui/material/Paper';
import Typography from '@mui/material/Typography';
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
  const isInline = variant === 'inline';
  return (
    <Paper
      className={cn(className)}
      elevation={isInline ? 0 : 1}
      role="status"
      sx={{
        mx: 'auto',
        my: isInline ? 2 : 3,
        display: 'flex',
        width: '100%',
        maxWidth: isInline ? 'none' : '28rem',
        flexShrink: 0,
        flexDirection: 'column',
        alignItems: 'center',
        alignSelf: 'center',
        border: '1px solid',
        borderColor: 'divider',
        borderRadius: isInline ? 2 : 3,
        px: isInline ? 2 : 4,
        py: isInline ? 2 : 5,
        textAlign: isInline ? 'left' : 'center',
        bgcolor: 'background.paper',
        color: 'text.secondary',
        boxShadow: isInline ? 'none' : undefined,
        '& > button': { mt: 2 },
      }}
    >
      {title != null && title !== '' ? (
        <Typography
          component="h3"
          variant="h6"
          color="text.primary"
          sx={{
            mb: 1,
            fontWeight: 600,
            lineHeight: 1.25,
          }}
        >
          {title}
        </Typography>
      ) : null}
      {description != null && !(typeof description === 'string' && description === '') ? (
        <Typography
          component="div"
          variant="body1"
          sx={{ m: 0, lineHeight: 1.6, color: 'text.secondary' }}
        >
          {description}
        </Typography>
      ) : null}
      {children !== undefined ? children : null}
    </Paper>
  );
};
