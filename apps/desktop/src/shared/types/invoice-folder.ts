export type InvoiceFolderGetResult = {
  success: boolean;
  folderPath?: string | null;
  error?: string;
};

export type InvoiceFolderChooseResult = {
  success: boolean;
  cancelled?: boolean;
  folderPath?: string;
  error?: string;
};

export type InvoiceFolderImportResult = {
  success: boolean;
  error?: string;
  createdCount?: number;
  skippedExistingCount?: number;
  unreadableFileNames?: readonly string[];
};
