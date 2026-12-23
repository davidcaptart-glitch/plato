import { localFetchApi } from './localApi';

/** Error de datos con un mensaje que se puede enseñar. */
export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

// Mismo contrato que la API de Nutrito, resuelto siempre en el propio móvil.
export const get = <T>(path: string) => localFetchApi<T>('GET', path);
export const put = <T>(path: string, body: unknown) => localFetchApi<T>('PUT', path, body);
export const post = <T>(path: string, body: unknown) => localFetchApi<T>('POST', path, body);
export const del = <T>(path: string) => localFetchApi<T>('DELETE', path);
