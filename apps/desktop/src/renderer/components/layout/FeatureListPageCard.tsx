import Box from '@mui/material/Box';
import type { SxProps, Theme } from '@mui/material/styles';
import React, { useCallback, useLayoutEffect, useRef, useState } from 'react';

import { pageLayoutSx } from '@/lib/page-layout-sx';

const EMPTY_SCROLL_RESET_DEPS: React.DependencyList = [];

export type FeatureListPageCardProps = {
  readonly toolbar?: React.ReactNode;
  readonly footer?: React.ReactNode;
  readonly children: React.ReactNode;
  /** When any dependency changes, the scroll area resets to the top. */
  readonly scrollResetDeps?: React.DependencyList;
  readonly hideScrollbar?: boolean;
  readonly cardSx?: SxProps<Theme>;
  /** Optional stable hook for E2E tests (root list card surface). */
  readonly dataTestId?: string;
};

const defaultCardSx: SxProps<Theme> = {
  flex: 1,
  minHeight: 0,
  minWidth: 0,
  width: '100%',
  maxWidth: '100%',
  mb: 2,
  display: 'flex',
  flexDirection: 'column',
  overflow: 'hidden',
};

/**
 * List shell: optional sticky toolbar (shadow when scrolled), scrollable body, optional fixed footer.
 * Matches the patients list chrome (hidden scrollbar by default).
 */
export const FeatureListPageCard: React.FC<FeatureListPageCardProps> = ({
  toolbar,
  footer,
  children,
  scrollResetDeps,
  hideScrollbar = true,
  cardSx,
  dataTestId,
}) => {
  const hasToolbar = toolbar != null;
  const [isToolbarFloating, setIsToolbarFloating] = useState(false);
  const listScrollRef = useRef<HTMLDivElement>(null);
  const prevScrollResetDepsRef = useRef<readonly unknown[] | null>(null);

  const handleListScroll = useCallback(
    (event: React.UIEvent<HTMLDivElement>) => {
      if (!hasToolbar) {
        return;
      }
      setIsToolbarFloating(event.currentTarget.scrollTop > 8);
    },
    [hasToolbar]
  );

  // Shallow-compare scrollResetDeps by value so parents can pass inline `[a, b]` each render.
  useLayoutEffect(() => {
    const nextDeps = scrollResetDeps ?? EMPTY_SCROLL_RESET_DEPS;
    const prevDeps = prevScrollResetDepsRef.current;
    const unchanged =
      prevDeps != null &&
      prevDeps.length === nextDeps.length &&
      prevDeps.every((value, index) => Object.is(value, nextDeps[index]));
    if (unchanged) {
      return;
    }
    prevScrollResetDepsRef.current = [...nextDeps];
    const node = listScrollRef.current;
    if (node) {
      node.scrollTop = 0;
    }
    setIsToolbarFloating(false);
  });

  const scrollSx: SxProps<Theme> = {
    flex: 1,
    minHeight: 0,
    minWidth: 0,
    overflowX: 'hidden',
    overflowY: 'auto',
    ...(hideScrollbar
      ? {
          scrollbarWidth: 'none',
          msOverflowStyle: 'none',
          '&::-webkit-scrollbar': { display: 'none' },
        }
      : {}),
  };

  const rootSx = [
    pageLayoutSx.contentSurface,
    defaultCardSx,
    ...(cardSx != null ? [cardSx] : []),
  ] as SxProps<Theme>;

  return (
    <Box sx={rootSx} data-testid={dataTestId}>
      <Box ref={listScrollRef} onScroll={handleListScroll} sx={scrollSx}>
        {hasToolbar ? (
          <Box
            component="header"
            sx={theme => ({
              position: 'sticky',
              top: 0,
              zIndex: 2,
              bgcolor: 'background.paper',
              px: 'var(--card-padding, 1.5rem)',
              pt: 3,
              pb: 2,
              borderBottom: '2px solid',
              borderColor: isToolbarFloating ? 'divider' : 'transparent',
              boxShadow: isToolbarFloating ? theme.shadows[6] : 'none',
              transition: theme.transitions.create(['box-shadow', 'border-color'], {
                duration: theme.transitions.duration.short,
              }),
            })}
          >
            {toolbar}
          </Box>
        ) : null}
        <Box sx={{ flex: '1 1 auto' }}>{children}</Box>
      </Box>
      {footer != null ? (
        <Box
          component="footer"
          sx={{
            flexShrink: 0,
            py: 1.25,
            px: 'var(--card-padding, 1.5rem)',
            borderTop: '1px solid',
            borderColor: 'divider',
            bgcolor: 'action.hover',
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            columnGap: 2,
            rowGap: 1,
          }}
        >
          {footer}
        </Box>
      ) : null}
    </Box>
  );
};
