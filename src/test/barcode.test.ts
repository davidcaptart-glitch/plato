import { describe, expect, it, beforeAll } from 'vitest';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { prepareZXingModule, readBarcodes } from 'zxing-wasm/reader';
import { writeBarcode } from 'zxing-wasm/writer';

// Proves the zxing-cpp WASM decoder (the one used on iPhone/desktop via
// `barcode-detector`) reads real barcode images, incl. small and noisy ones.
// The writer produces an SVG; we rasterise its bars to a grayscale bitmap.

const CODE = '4006381333931';
const require = createRequire(import.meta.url);

type Bitmap = { data: Uint8ClampedArray; width: number; height: number; colorSpace: 'srgb' };

beforeAll(async () => {
  const wasmBinary = readFileSync(require.resolve('zxing-wasm/reader/zxing_reader.wasm'));
  await prepareZXingModule({ overrides: { wasmBinary }, fireImmediately: true });
});

async function barcodeBitmap(): Promise<Bitmap> {
  const { svg, error } = await writeBarcode(CODE, { format: 'EAN-13', scale: 3, withQuietZones: true });
  expect(error).toBeFalsy();
  const width = Number(/<svg width="(\d+)"/.exec(svg)![1]);
  const height = Number(/<svg width="\d+" height="(\d+)"/.exec(svg)![1]);
  const gray = new Uint8Array(width * height).fill(255);
  for (const [, x, w] of svg.matchAll(/M(\d+) 0h(\d+)v/g)) {
    for (let row = 0; row < height; row++) gray.fill(0, row * width + +x, row * width + +x + +w);
  }
  return toBitmap(gray, width, height);
}

function toBitmap(gray: Uint8Array, width: number, height: number): Bitmap {
  const data = new Uint8ClampedArray(width * height * 4);
  gray.forEach((v, i) => data.set([v, v, v, 255], i * 4));
  return { data, width, height, colorSpace: 'srgb' };
}

/** Nearest-neighbour downscale, like a low-res camera frame. */
function downscale(b: Bitmap, factor: number): Bitmap {
  const width = Math.round(b.width / factor);
  const height = Math.round(b.height / factor);
  const gray = new Uint8Array(width * height);
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) gray[y * width + x] = b.data[(Math.floor(y * factor) * b.width + Math.floor(x * factor)) * 4];
  return toBitmap(gray, width, height);
}

/** Deterministic grain + reduced contrast. */
function noisy(b: Bitmap, amount: number): Bitmap {
  let seed = 12345;
  const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32) - 0.5;
  const gray = new Uint8Array(b.width * b.height);
  gray.forEach((_, i) => {
    const v = 60 + (b.data[i * 4] / 255) * 130; // dark grey on light grey
    gray[i] = Math.max(0, Math.min(255, v + rnd() * amount));
  });
  return toBitmap(gray, b.width, b.height);
}

const decode = async (b: Bitmap) =>
  (await readBarcodes(b as unknown as ImageData, { formats: ['EAN-13', 'EAN-8', 'UPC-A', 'UPC-E', 'Code128', 'Code39', 'ITF'] })).map(
    (r) => r.text,
  );

describe('zxing WASM barcode decoding', () => {
  it('decodes a clean EAN-13', async () => {
    expect(await decode(await barcodeBitmap())).toEqual([CODE]);
  });
  it('decodes a downscaled EAN-13', async () => {
    expect(await decode(downscale(await barcodeBitmap(), 1.6))).toEqual([CODE]);
  });
  it('decodes a noisy, low-contrast EAN-13', async () => {
    expect(await decode(noisy(await barcodeBitmap(), 40))).toEqual([CODE]);
  });
  it('finds nothing in a blank image', async () => {
    expect(await decode(toBitmap(new Uint8Array(200 * 100).fill(255), 200, 100))).toEqual([]);
  });
});
