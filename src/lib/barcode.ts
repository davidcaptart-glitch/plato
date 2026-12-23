/**
 * Barcode decoding for the scanner. Loaded lazily (only when the scanner opens).
 *
 * Android Chrome has a native BarcodeDetector. iPhone/Safari and desktop don't, so
 * there we use the `barcode-detector` ponyfill, which decodes with zxing-cpp compiled
 * to WebAssembly (far more reliable than the old JS decoders). The .wasm file is
 * self-hosted (Vite emits it into dist/assets) instead of coming from a CDN.
 */

export const BARCODE_FORMATS = ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128', 'code_39', 'itf'] as const;

/** The part of the BarcodeDetector API we use (native and ponyfill both fit). */
export interface Detector {
  detect(source: ImageBitmapSource): Promise<{ rawValue: string }[]>;
}

let detectorPromise: Promise<Detector> | undefined;

/** Returns a shared detector; picks native if it supports EAN-13, else the WASM ponyfill. */
export function getDetector(): Promise<Detector> {
  detectorPromise ??= createDetector().catch((e) => {
    detectorPromise = undefined; // allow a retry after a failed load
    throw e;
  });
  return detectorPromise;
}

async function createDetector(): Promise<Detector> {
  const Native = (globalThis as { BarcodeDetector?: typeof import('barcode-detector/ponyfill').BarcodeDetector }).BarcodeDetector;
  if (Native) {
    try {
      const supported = await Native.getSupportedFormats();
      if (supported.includes('ean_13')) return new Native({ formats: [...BARCODE_FORMATS] });
    } catch {
      /* native API unusable, fall through to WASM */
    }
  }
  const [{ BarcodeDetector, prepareZXingModule }, { default: wasmUrl }] = await Promise.all([
    import('barcode-detector/ponyfill'),
    import('zxing-wasm/reader/zxing_reader.wasm?url'),
  ]);
  // Serve the .wasm from our own origin instead of the default CDN.
  prepareZXingModule({
    overrides: {
      locateFile: (path: string, prefix: string) => (path.endsWith('.wasm') ? wasmUrl : prefix + path),
    },
  });
  return new BarcodeDetector({ formats: [...BARCODE_FORMATS] });
}

/** First barcode found in the image/video/canvas, or null. Throws if the decoder fails to load/run. */
export async function detectCode(source: ImageBitmapSource): Promise<string | null> {
  const detector = await getDetector();
  const results = await detector.detect(source);
  const value = results[0]?.rawValue?.trim();
  return value || null;
}
