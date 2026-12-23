import { useEffect, useRef, useState } from 'react';
import { Camera, Keyboard, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { detectCode, getDetector } from '@/lib/barcode';
import { t as translateGlobal, useI18n } from '@/lib/i18n';


const START_TIMEOUT_MS = 10_000;
const SCAN_INTERVAL_MS = 100;
const PHOTO_MAX_SIDE = 2000;

function stopStream(stream: MediaStream | null) {
  stream?.getTracks().forEach((t) => t.stop());
}

/** Draws the image onto a canvas whose long side is at most `maxSide` px. */
function toCanvas(img: ImageBitmap | HTMLImageElement, w: number, h: number, maxSide: number) {
  const scale = Math.min(1, maxSide / Math.max(w, h));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(w * scale));
  canvas.height = Math.max(1, Math.round(h * scale));
  canvas.getContext('2d')?.drawImage(img, 0, 0, canvas.width, canvas.height);
  return { canvas, scaled: scale < 1 };
}

/** Decodes the photo (downscaled first, full size as a retry). Returns null if no barcode is found. */
async function scanPhoto(file: File): Promise<string | null> {
  let source: ImageBitmap | HTMLImageElement;
  let w: number;
  let h: number;
  let url: string | undefined;
  if (typeof createImageBitmap === 'function') {
    const bmp = await createImageBitmap(file);
    source = bmp;
    w = bmp.width;
    h = bmp.height;
  } else {
    url = URL.createObjectURL(file);
    const img = new Image();
    img.src = url;
    await img.decode();
    source = img;
    w = img.naturalWidth;
    h = img.naturalHeight;
  }
  try {
    const small = toCanvas(source, w, h, PHOTO_MAX_SIDE);
    const found = await detectCode(small.canvas);
    if (found || !small.scaled) return found;
    return await detectCode(toCanvas(source, w, h, Infinity).canvas);
  } finally {
    if (url) URL.revokeObjectURL(url);
    if ('close' in source) source.close();
  }
}

/**
 * Camera barcode scanner. The decoder (native BarcodeDetector, or zxing WASM
 * on iPhone/desktop) is only downloaded when the scanner is opened. We run our
 * own camera loop: HD video, the whole frame is scanned ~10x per second.
 * "Take photo" uses the native camera app via a file input and the same decoder.
 */
export function BarcodeScanner({ onDetected, onCancel }: { onDetected: (code: string) => void; onCancel: () => void }) {
  const { t } = useI18n();
  const callback = useRef(onDetected);
  callback.current = onDetected;
  const videoRef = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const [status, setStatus] = useState<'starting' | 'scanning' | 'photo' | 'error'>('starting');
  const [error, setError] = useState('');
  const [errorDetail, setErrorDetail] = useState('');
  const [manual, setManual] = useState('');
  const [photoBusy, setPhotoBusy] = useState(false);
  const [photoError, setPhotoError] = useState('');
  const [photoDetail, setPhotoDetail] = useState('');

  useEffect(() => {
    let cancelled = false;
    let started = false;
    let timedOut = false;
    let loop: ReturnType<typeof setTimeout> | undefined;

    const fail = (message: string, detail: string) => {
      stopStream(stream.current);
      stream.current = null;
      setStatus('error');
      setError(message);
      setErrorDetail(detail);
    };

    const timer = setTimeout(() => {
      if (cancelled || started) return;
      timedOut = true;
      fail(translateGlobal('scanner.timeout'), 'timeout: video never started playing');
    }, START_TIMEOUT_MS);

    // One detect at a time, scheduled after the previous one finished.
    const scan = async (video: HTMLVideoElement) => {
      if (cancelled) return;
      try {
        if (video.readyState >= 2) {
          const code = await detectCode(video);
          if (cancelled) return;
          if (code) {
            cancelled = true; // stop the loop
            stopStream(stream.current);
            stream.current = null;
            navigator.vibrate?.(40);
            callback.current(code);
            return;
          }
        }
      } catch {
        /* a single failed frame is ignored; the next one is tried */
      }
      loop = setTimeout(() => scan(video), SCAN_INTERVAL_MS);
    };

    (async () => {
      try {
        const media = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } },
          audio: false,
        });
        if (cancelled || timedOut) {
          stopStream(media);
          return;
        }
        stream.current = media;
        const video = videoRef.current;
        if (!video) return;
        video.srcObject = media;
        await video.play();
        if (cancelled || timedOut) return;
        started = true;
        clearTimeout(timer);
        setStatus('scanning');
        void getDetector().catch(() => {}); // warm up; real errors surface when scanning
        scan(video);
      } catch (e: unknown) {
        clearTimeout(timer);
        if (cancelled || timedOut) return;
        started = true;
        const msg = e instanceof Error ? `${e.name}: ${e.message}` : String(e);
        fail(
          /NotAllowedError|permission/i.test(msg)
            ? translateGlobal('scanner.denied')
            : translateGlobal('scanner.startFailed'),
          msg,
        );
      }
    })();

    return () => {
      cancelled = true;
      clearTimeout(timer);
      clearTimeout(loop);
      stopStream(stream.current);
      stream.current = null;
    };
  }, []);

  const onPhoto = async (file: File) => {
    setPhotoBusy(true);
    setPhotoError('');
    setPhotoDetail('');
    setStatus('photo'); // camera is off while the photo is read
    stopStream(stream.current);
    stream.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
    try {
      const code = await scanPhoto(file);
      if (code) {
        navigator.vibrate?.(40);
        callback.current(code);
        return;
      }
      setPhotoError(t('scanner.noBarcodePhoto'));
    } catch (e) {
      // The decoder or the image failed (not the same as "nothing found").
      setPhotoError(t('scanner.photoFailed'));
      setPhotoDetail(e instanceof Error ? `${e.name}: ${e.message}` : String(e));
    } finally {
      if (fileInput.current) fileInput.current.value = '';
      setPhotoBusy(false);
    }
  };

  const submitManual = () => {
    const code = manual.replace(/\D/g, '');
    if (code.length >= 6) onDetected(code);
  };

  return (
    <div className="space-y-3">
      <div className="relative mx-auto aspect-[4/3] w-full max-w-sm overflow-hidden rounded-xl bg-black">
        <video
          ref={videoRef}
          autoPlay
          muted
          playsInline
          className={`h-full w-full object-cover ${status === 'scanning' ? '' : 'invisible'}`}
        />
        {status === 'scanning' && (
          // Guide frame only; the whole camera frame is scanned, not just this box.
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <div className="h-2/5 w-4/5 rounded-lg border-2 border-white/80 shadow-[0_0_0_9999px_rgba(0,0,0,0.25)]" />
          </div>
        )}
        {status === 'photo' && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-muted p-6 text-center text-sm text-muted-foreground">
            {photoBusy && <Loader2 className="h-7 w-7 animate-spin" />}
            <p>{photoBusy ? t('scanner.readingPhoto') : t('scanner.cameraOff')}</p>
          </div>
        )}
        {status === 'starting' && (
          <div className="absolute inset-0 flex items-center justify-center text-white">
            <Loader2 className="h-7 w-7 animate-spin" />
          </div>
        )}
        {status === 'error' && (
          <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center text-sm text-white">
            <p>{error}</p>
            {errorDetail && <p className="mt-2 break-words text-xs opacity-70">{errorDetail}</p>}
          </div>
        )}
      </div>
      {status === 'scanning' && (
        <p className="text-center text-sm text-muted-foreground">{t('scanner.pointCamera')}</p>
      )}

      <div className="space-y-1">
        <Button variant="outline" className="w-full" disabled={photoBusy} onClick={() => fileInput.current?.click()}>
          {photoBusy ? <Loader2 className="animate-spin" /> : <Camera />}
          {photoBusy ? t('scanner.readingPhoto') : t('scanner.takePhoto')}
        </Button>
        <input
          ref={fileInput}
          type="file"
          accept="image/*"
          capture="environment"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) onPhoto(file);
            else e.target.value = '';
          }}
        />
        {photoError && <p className="text-sm text-destructive">{photoError}</p>}
        {photoDetail && <p className="break-words text-xs text-muted-foreground">{photoDetail}</p>}
      </div>

      <div className="flex items-center gap-2">
        <Keyboard className="h-4 w-4 flex-shrink-0 text-muted-foreground" />
        <Input
          inputMode="numeric"
          placeholder={t('scanner.typePlaceholder')}
          value={manual}
          onChange={(e) => setManual(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && submitManual()}
        />
        <Button variant="outline" onClick={submitManual} disabled={manual.replace(/\D/g, '').length < 6}>
          {t('common.go')}
        </Button>
      </div>
      <Button variant="ghost" className="w-full" onClick={onCancel}>
        {t('common.cancel')}
      </Button>
    </div>
  );
}
