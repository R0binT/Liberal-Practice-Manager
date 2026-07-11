import appLogo from '@assets/logo-square.png';
import LockOutlinedIcon from '@mui/icons-material/LockOutlined';
import MenuIcon from '@mui/icons-material/Menu';
import AppBar from '@mui/material/AppBar';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import MuiDrawer from '@mui/material/Drawer';
import IconButton from '@mui/material/IconButton';
import { useTheme } from '@mui/material/styles';
import Toolbar from '@mui/material/Toolbar';
import Typography from '@mui/material/Typography';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { Outlet, useLocation } from 'react-router-dom';

const mainOutletWrapperSx = {
  flex: 1,
  minHeight: 0,
  display: 'flex',
  flexDirection: 'column' as const,
  overflow: 'hidden',
};

import Navigation from '@/components/Navigation';
import { useAppShell } from '@/contexts/AppShellContext';
import { canAccessView } from '@/lib/commercial-access';
import { getRouteTitleKey } from '@/routes/route-title';

/** Balance: readable wrapped labels without an overly wide rail. */
const DRAWER_WIDTH_PX = 256;

export const DashboardShell: React.FC = () => {
  const theme = useTheme();
  const { t } = useTranslation();
  const location = useLocation();
  const {
    commercialAccess,
    handleLockSession,
    isSessionLockDisabled,
    isMobileDrawerOpen,
    setMobileDrawerOpen,
    navigateToView,
    topBarActions,
  } = useAppShell();
  const pageTitle = t(getRouteTitleKey(location.pathname));
  const handleCloseDrawer = (): void => setMobileDrawerOpen(false);
  const handleToggleDrawer = (): void => setMobileDrawerOpen(!isMobileDrawerOpen);

  const drawerPaper = (
    <Box
      sx={{
        display: 'flex',
        height: '100%',
        flexDirection: 'column',
        bgcolor: 'background.paper',
        color: 'text.primary',
        overflowX: 'hidden',
        maxWidth: '100%',
      }}
    >
      <Toolbar
        sx={{
          flexDirection: 'column',
          alignItems: 'stretch',
          gap: 1.25,
          py: 2,
          minHeight: 'auto',
          borderBottom: '1px solid',
          borderColor: 'divider',
        }}
      >
        <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-start', gap: 1 }}>
          <Box
            sx={{
              display: 'flex',
              flex: 1,
              flexDirection: 'row',
              alignItems: 'center',
              gap: 1.5,
              minWidth: 0,
              justifyContent: 'flex-start',
            }}
          >
            <Box
              sx={{
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
                borderRadius: 1,
                border: '1px solid',
                borderColor: 'divider',
                bgcolor: 'background.default',
                p: 0.5,
              }}
            >
              <Box
                component="img"
                src={appLogo}
                alt=""
                sx={{
                  width: 40,
                  height: 40,
                  display: 'block',
                  borderRadius: 0.75,
                  objectFit: 'cover',
                }}
              />
            </Box>
            <Box sx={{ minWidth: 0, flex: 1, overflow: 'hidden' }}>
              <Typography
                variant="subtitle1"
                sx={{
                  fontWeight: 700,
                  lineHeight: 1.25,
                  whiteSpace: 'normal',
                  overflowWrap: 'break-word',
                  wordBreak: 'break-word',
                }}
              >
                {t('app.productName')}
              </Typography>
              <Typography
                variant="caption"
                color="text.secondary"
                sx={{
                  lineHeight: 1.35,
                  display: 'block',
                  mt: 0.25,
                  whiteSpace: 'normal',
                  overflowWrap: 'break-word',
                  wordBreak: 'break-word',
                }}
              >
                {t('app.tagline')}
              </Typography>
            </Box>
          </Box>
        </Box>
      </Toolbar>
      <Box sx={{ flex: 1, minHeight: 0, minWidth: 0, overflowY: 'auto', overflowX: 'hidden' }}>
        <Navigation
          onNavigate={navigateToView}
          canAccessView={view => canAccessView(commercialAccess, view)}
        />
      </Box>
      {!isSessionLockDisabled ? (
        <Box
          sx={{
            flexShrink: 0,
            borderTop: '1px solid',
            borderColor: 'divider',
            px: 2,
            py: 2,
            bgcolor: 'background.paper',
          }}
        >
          <Button
            type="button"
            fullWidth
            variant="outlined"
            color="inherit"
            startIcon={<LockOutlinedIcon />}
            onClick={() => void handleLockSession()}
            aria-label={t('auth.lockApp')}
            sx={{
              justifyContent: 'flex-start',
              textTransform: 'none',
              fontWeight: 500,
              borderColor: 'divider',
              color: 'text.primary',
              whiteSpace: 'normal',
              textAlign: 'left',
              py: 1,
            }}
          >
            {t('auth.lockApp')}
          </Button>
        </Box>
      ) : null}
    </Box>
  );

  return (
    <Box
      sx={{
        display: 'flex',
        height: '100vh',
        maxHeight: '100vh',
        minHeight: 0,
        width: '100%',
        overflow: 'hidden',
        bgcolor: 'background.default',
      }}
    >
      <AppBar
        position="fixed"
        elevation={0}
        sx={{
          zIndex: theme.zIndex.drawer + 1,
          width: { md: `calc(100% - ${DRAWER_WIDTH_PX}px)` },
          ml: { md: `${DRAWER_WIDTH_PX}px` },
        }}
      >
        <Toolbar>
          <IconButton
            type="button"
            color="inherit"
            edge="start"
            onClick={handleToggleDrawer}
            aria-label={isMobileDrawerOpen ? t('common.close') : t('app.sidebar')}
            sx={{ mr: 2, display: { md: 'none' } }}
          >
            <MenuIcon />
          </IconButton>
          <Typography
            variant="h6"
            component="h1"
            noWrap
            sx={{ fontWeight: 600, color: 'text.primary', minWidth: 0, flexShrink: 1 }}
          >
            {pageTitle}
          </Typography>
          <Box sx={{ flex: 1 }} />
          {topBarActions ? (
            // Single row that scrolls horizontally when actions do not fit:
            // the fixed AppBar must never grow taller than the main content's
            // top padding, or it would cover the page content.
            <Box
              sx={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'flex-end',
                flexWrap: 'nowrap',
                gap: 1.5,
                minWidth: 0,
                overflowX: 'auto',
                maxWidth: '100%',
                '& > *': { flexShrink: 0 },
              }}
            >
              {topBarActions}
            </Box>
          ) : null}
        </Toolbar>
      </AppBar>
      <MuiDrawer
        variant="permanent"
        open
        sx={{
          display: { xs: 'none', md: 'block' },
          width: DRAWER_WIDTH_PX,
          flexShrink: 0,
          '& .MuiDrawer-paper': {
            width: DRAWER_WIDTH_PX,
            maxWidth: '100%',
            boxSizing: 'border-box',
            overflowX: 'hidden',
          },
        }}
      >
        {drawerPaper}
      </MuiDrawer>
      <MuiDrawer
        variant="temporary"
        open={isMobileDrawerOpen}
        onClose={handleCloseDrawer}
        ModalProps={{ keepMounted: true }}
        sx={{
          display: { xs: 'block', md: 'none' },
          '& .MuiDrawer-paper': {
            width: `min(${DRAWER_WIDTH_PX}px, 92vw)`,
            boxSizing: 'border-box',
            overflowX: 'hidden',
            top: { xs: 56, sm: 64 },
            height: { xs: 'calc(100% - 56px)', sm: 'calc(100% - 64px)' },
          },
        }}
      >
        {drawerPaper}
      </MuiDrawer>
      <Box
        component="main"
        id="main-content"
        tabIndex={-1}
        sx={{
          flex: '1 1 0',
          width: { md: `calc(100% - ${DRAWER_WIDTH_PX}px)` },
          minWidth: 0,
          minHeight: 0,
          pt: {
            xs: `calc(56px + ${theme.spacing(2)})`,
            sm: `calc(64px + ${theme.spacing(3)})`,
          },
          px: { xs: 2, sm: 3 },
          pb: { xs: 2, sm: 3 },
          display: 'flex',
          flexDirection: 'column',
          overflowX: 'hidden',
          overflowY: 'hidden',
          bgcolor: 'background.default',
          '&:focus': { outline: 'none' },
          '&:focus-visible': {
            outlineWidth: 2,
            outlineStyle: 'solid',
            outlineColor: 'primary.main',
            outlineOffset: 2,
          },
        }}
      >
        <Box sx={mainOutletWrapperSx}>
          <Outlet />
        </Box>
      </Box>
    </Box>
  );
};
