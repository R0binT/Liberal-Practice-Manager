import Box from '@mui/material/Box';
import type { SxProps, Theme } from '@mui/material/styles';
import React from 'react';
import { useTranslation } from 'react-i18next';

interface ProBadgeProps {
  size?: 'compact' | 'default';
  sx?: SxProps<Theme>;
}

const ProBadge: React.FC<ProBadgeProps> = ({ size = 'default', sx }) => {
  const { t } = useTranslation();
  const sizeSx =
    size === 'compact'
      ? {
          px: 0.65,
          py: 0.15,
          fontSize: '0.58rem',
        }
      : {
          px: 0.75,
          py: 0.2,
          fontSize: '0.62rem',
        };

  return (
    <Box
      component="span"
      sx={[
        {
          display: 'inline-flex',
          ...sizeSx,
          borderRadius: 999,
          bgcolor: '#facc15',
          color: '#1f2937',
          fontWeight: 700,
          letterSpacing: '0.06em',
          textTransform: 'uppercase',
          lineHeight: 1.2,
          boxShadow: 'inset 0 0 0 1px rgba(0,0,0,0.08)',
          whiteSpace: 'nowrap',
        },
        ...(Array.isArray(sx) ? sx : sx ? [sx] : []),
      ]}
    >
      {t('commercialAccess.proBadge', { defaultValue: 'PRO' })}
    </Box>
  );
};

export default ProBadge;
