/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_LICENSE_SERVER_BASE_URL?: string;
  /** If set, this exact passphrase activates offline Pro (no license server). */
  readonly VITE_OFFLINE_DEV_LICENSE_KEY?: string;
  readonly VITE_ENABLE_STRICT_MODE?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
