/// <reference types="vite/client" />
interface ImportMetaEnv {
  readonly VITE_SKYE_HARNESS_URL?: string;
}
interface ImportMeta {
  readonly env: ImportMetaEnv;
}
