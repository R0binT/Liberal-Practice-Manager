import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Typography from '@mui/material/Typography';
import React, { Component, ErrorInfo, ReactNode } from 'react';

import i18n from '@/i18n/config';

interface AppErrorBoundaryProps {
  readonly children: ReactNode;
}

interface AppErrorBoundaryState {
  readonly hasError: boolean;
  readonly error?: Error;
}

/**
 * Catches lazy-load and runtime errors in routed feature views.
 */
export class AppErrorBoundary extends Component<AppErrorBoundaryProps, AppErrorBoundaryState> {
  constructor(props: AppErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(error: Error): AppErrorBoundaryState {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo): void {
    console.error('Error caught by boundary:', error, errorInfo);
  }

  render(): ReactNode {
    if (this.state.hasError) {
      return (
        <Box
          sx={{
            p: 4,
            textAlign: 'center',
            bgcolor: 'background.default',
            color: 'text.primary',
          }}
        >
          <Typography variant="h6" component="h2" sx={{ fontWeight: 600 }}>
            {i18n.t('common.loadingError')}
          </Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
            {i18n.t('common.loadingErrorDescription')}
          </Typography>
          <Button
            type="button"
            variant="contained"
            color="primary"
            sx={{ mt: 2 }}
            onClick={() => window.location.reload()}
          >
            {i18n.t('common.reload')}
          </Button>
          {this.state.error && (
            <Box component="details" sx={{ mt: 2, textAlign: 'left' }}>
              <Typography component="summary" sx={{ cursor: 'pointer', color: 'primary.main' }}>
                {i18n.t('common.errorDetails')}
              </Typography>
              <Box
                component="pre"
                sx={{
                  mt: 1,
                  maxHeight: 192,
                  overflow: 'auto',
                  borderRadius: 1,
                  border: '1px solid',
                  borderColor: 'divider',
                  bgcolor: 'background.paper',
                  p: 1.5,
                  fontSize: '0.75rem',
                  color: 'text.primary',
                }}
              >
                {this.state.error.toString()}
              </Box>
            </Box>
          )}
        </Box>
      );
    }
    return this.props.children;
  }
}
