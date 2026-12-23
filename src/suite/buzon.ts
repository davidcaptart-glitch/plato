/*
 * Buzón de la suite: base IndexedDB «suite», almacén «buzon», una clave por esquema.
 * Es el mismo que describe Dominada. Cada app escribe solo sus claves y lee las de las demás.
 * El contrato está en docs/contrato-suite.md.
 */

export interface Sobre<T> {
  esquema: string;
  origen: string;
  versionApp: string | number;
  /** Instante ISO. Sirve de identificador del envío. */
  generado: string;
  desde: string;
  hasta: string;
  datos: T;
}

function abrir(): Promise<IDBDatabase> {
  return new Promise((ok, mal) => {
    // Sin número de versión: si otra app sube la versión de la base, esta sigue pudiendo abrirla.
    const req = indexedDB.open('suite');
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains('buzon')) req.result.createObjectStore('buzon');
    };
    req.onsuccess = () => ok(req.result);
    req.onerror = () => mal(req.error);
    req.onblocked = () => mal(new Error('Otra app de la suite está ocupando el buzón. Ciérrala y prueba otra vez.'));
  });
}

async function tx<T>(modo: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest | void): Promise<T | undefined> {
  if (typeof indexedDB === 'undefined') return undefined; // pruebas en Node
  const db = await abrir();
  try {
    return await new Promise<T | undefined>((ok, mal) => {
      const t = db.transaction('buzon', modo);
      const r = f(t.objectStore('buzon'));
      t.oncomplete = () => ok(r ? (r.result as T) : undefined);
      t.onerror = t.onabort = () => mal(t.error);
    });
  } finally {
    // Se cierra siempre: una conexión abierta impediría a otra app actualizar la base.
    db.close();
  }
}

export const leerBuzon = (esquema: string) => tx<unknown>('readonly', (s) => s.get(esquema));
export const dejarEnBuzon = (sobre: Sobre<unknown>) => tx<void>('readwrite', (s) => void s.put(sobre, sobre.esquema));
export const vaciarBuzon = (esquemas: string[]) => tx<void>('readwrite', (s) => esquemas.forEach((e) => s.delete(e)));
