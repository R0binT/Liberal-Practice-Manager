/**
 * Best-effort removal of files on disk (e.g. invoice/quote PDFs during GDPR flows).
 */
export type FileDeletionPort = {
  /** Returns true if the path existed and was removed, false otherwise. */
  readonly tryUnlinkIfExists: (filePath: string) => boolean;
};
