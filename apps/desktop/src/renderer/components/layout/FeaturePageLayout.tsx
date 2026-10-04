import Box from '@mui/material/Box';
import React from 'react';
import { createPortal } from 'react-dom';

import { useTopBarActionsHost } from '@/contexts/TopBarActionsHostContext';
import { layoutSx } from '@/lib/layout-sx';

const isEmptyNode = (node: React.ReactNode): boolean =>
  node == null || node === false || node === '';

export interface FeaturePageLayoutProps {
  /** Short description under the AppBar title (left). */
  readonly intro?: React.ReactNode;
  /** Primary actions (right), e.g. buttons. */
  readonly actions?: React.ReactNode;
  readonly children: React.ReactNode;
}

/**
 * Shared shell for authenticated feature routes: optional intro + actions row, then main body.
 * Keeps page structure consistent across the app.
 */
export const FeaturePageLayout: React.FC<FeaturePageLayoutProps> = ({
  intro,
  actions,
  children,
}) => {
  const topBarActionsHost = useTopBarActionsHost();
  const hasHeaderContent = !isEmptyNode(intro);
  const topBarActions =
    topBarActionsHost && !isEmptyNode(actions) ? createPortal(actions, topBarActionsHost) : null;

  return (
    <>
      {topBarActions}
      <Box sx={layoutSx.viewShell}>
        <Box sx={[layoutSx.featurePageHeader, !hasHeaderContent ? { mb: 0, minHeight: 0 } : null]}>
          <Box sx={layoutSx.featurePageHeaderIntro}>{intro}</Box>
        </Box>
        <Box sx={layoutSx.featurePageBody}>{children}</Box>
      </Box>
    </>
  );
};
