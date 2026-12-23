/// <reference types="vite/client" />

declare const __APP_VERSION__: string;

interface ImportMetaEnv {
  /** Moneda por defecto de los alimentos nuevos (código de 3 letras). */
  readonly VITE_DEFAULT_CURRENCY?: string;
}
declare const __OCR_VERSION__: string;
