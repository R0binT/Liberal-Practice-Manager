import fs from 'node:fs';

import type { FileDeletionPort } from '@practice-manager/application';

export const fileDeletionPort: FileDeletionPort = {
  tryUnlinkIfExists: (filePath: string): boolean => {
    try {
      if (fs.existsSync(filePath)) {
        fs.unlinkSync(filePath);
        return true;
      }
    } catch {
      /* best-effort */
    }
    return false;
  },
};
