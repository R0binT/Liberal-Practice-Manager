import InfoOutlinedIcon from '@mui/icons-material/InfoOutlined';
import Box from '@mui/material/Box';
import IconButton from '@mui/material/IconButton';
import type { SxProps, Theme } from '@mui/material/styles';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import React from 'react';

/** Screen-reader-only; pair with `aria-describedby` on the related input. */
export const TOOLBAR_FILTER_FIELD_HINT_HIDDEN_SX: SxProps<Theme> = {
  clip: 'rect(0 0 0 0)',
  clipPath: 'inset(50%)',
  height: '1px',
  margin: '-1px',
  overflow: 'hidden',
  padding: 0,
  position: 'absolute',
  width: '1px',
  whiteSpace: 'nowrap',
  border: 0,
};

export type ToolbarFilterFieldHeadingProps = {
  readonly htmlFor: string;
  readonly label: string;
  readonly hintId: string;
  readonly hintText: string;
  /** Short phrase for the info control, e.g. translated `filterBarHintTriggerAria`. */
  readonly hintTriggerAria: string;
};

/**
 * Compact uppercase label + optional info tooltip; long copy stays off-screen for SR via `hintId`.
 */
export const ToolbarFilterFieldHeading: React.FC<ToolbarFilterFieldHeadingProps> = ({
  htmlFor,
  label,
  hintId,
  hintText,
  hintTriggerAria,
}) => (
  <Box sx={{ position: 'relative' }}>
    <Box id={hintId} component="span" sx={TOOLBAR_FILTER_FIELD_HINT_HIDDEN_SX}>
      {hintText}
    </Box>
    <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, minHeight: 22 }}>
      <Typography
        component="label"
        variant="caption"
        htmlFor={htmlFor}
        sx={{
          color: 'text.secondary',
          fontWeight: 600,
          fontSize: '0.6875rem',
          textTransform: 'uppercase',
          letterSpacing: '0.07em',
          lineHeight: 1.2,
          userSelect: 'none',
        }}
      >
        {label}
      </Typography>
      <Tooltip title={hintText} arrow placement="top" enterDelay={350}>
        <IconButton
          type="button"
          size="small"
          aria-label={`${hintTriggerAria} (${label})`}
          sx={{
            p: 0.125,
            ml: -0.25,
            color: 'text.disabled',
            '&:hover': { color: 'primary.main', bgcolor: 'transparent' },
          }}
        >
          <InfoOutlinedIcon sx={{ fontSize: 15 }} />
        </IconButton>
      </Tooltip>
    </Box>
  </Box>
);
