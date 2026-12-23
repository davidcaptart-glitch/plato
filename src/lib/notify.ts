import { toast } from 'sonner';

/** Report a failed (usually background) write to the user. */
export function reportError(error: unknown, message = 'Algo ha fallado') {
  console.error(message, error);
  toast.error(message, {
    description: error instanceof Error && error.message ? error.message : undefined,
  });
}

/**
 * Fire-and-forget for writes: the local cache is updated immediately (optimistic),
 * so we don't block the UI on the request – we only surface failures.
 */
export function background(promise: Promise<unknown>, message?: string) {
  promise.catch((e) => reportError(e, message ?? 'No se ha podido guardar el cambio'));
}
