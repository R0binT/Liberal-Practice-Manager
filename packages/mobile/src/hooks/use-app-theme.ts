import { useMemo } from 'react';

import { usePreferences } from '@/contexts/preferences-context';
import { getAppTheme, type AppTheme } from '../../app/theme';

export const useAppTheme = (): AppTheme => {
  const { resolvedScheme } = usePreferences();
  return useMemo(() => getAppTheme(resolvedScheme), [resolvedScheme]);
};
