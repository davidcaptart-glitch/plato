import { useId, type ReactNode } from 'react';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';

/** Texto a número con coma o punto. Vacío o inválido = undefined. */
export function aNumero(texto: string): number | undefined {
  const s = texto.trim().replace(',', '.');
  return /^\d+(\.\d*)?$|^\.\d+$/.test(s) ? Number(s) : undefined;
}
export const aTexto = (n: number | undefined) => (n === undefined ? '' : String(Math.round(n * 100) / 100).replace('.', ','));

export function Campo({
  etiqueta, ayuda, error, valor, onCambio, unidad, tipo = 'decimal', placeholder, max,
}: {
  etiqueta: string; ayuda?: string; error?: string; valor: string; onCambio: (v: string) => void; unidad?: string;
  tipo?: 'decimal' | 'date' | 'text'; placeholder?: string; max?: string;
}) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="mb-1 block text-sm font-medium">{etiqueta}</label>
      <div className="flex items-center gap-2">
        <Input
          id={id}
          type={tipo === 'date' ? 'date' : 'text'}
          inputMode={tipo === 'decimal' ? 'decimal' : undefined}
          value={valor}
          max={max}
          placeholder={placeholder}
          aria-invalid={error ? true : undefined}
          aria-describedby={error || ayuda ? `${id}-a` : undefined}
          onChange={(e) => onCambio(e.target.value)}
          className={cn('h-11 text-base', tipo === 'decimal' && 'max-w-32', error && 'border-destructive')}
        />
        {unidad && <span className="text-sm text-muted-foreground">{unidad}</span>}
      </div>
      {(error || ayuda) && (
        <p id={`${id}-a`} role={error ? 'alert' : undefined} className={cn('mt-1 text-sm', error ? 'text-destructive' : 'text-muted-foreground')}>
          {error ?? ayuda}
        </p>
      )}
    </div>
  );
}

export function Opciones<T extends string>({
  etiqueta, valor, opciones, onCambio, error, columnas = false,
}: {
  etiqueta: string; valor: T | undefined; opciones: ReadonlyArray<readonly [T, string, string?]>; onCambio: (v: T) => void; error?: string; columnas?: boolean;
}) {
  const nombre = useId();
  return (
    <fieldset>
      <legend className="mb-1.5 text-sm font-medium">{etiqueta}</legend>
      <div className={columnas ? 'grid gap-2' : 'flex flex-wrap gap-2'}>
        {opciones.map(([v, texto, detalle]) => (
          <label
            key={v}
            className={cn(
              'flex min-h-11 cursor-pointer flex-col justify-center rounded-xl border px-3.5 py-2 text-sm transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-primary',
              valor === v ? 'border-primary bg-primary/10 font-medium text-primary' : 'border-gray-200 bg-white',
            )}
          >
            <input type="radio" name={nombre} className="sr-only" checked={valor === v} onChange={() => onCambio(v)} />
            <span>{texto}</span>
            {detalle && <span className="font-normal text-muted-foreground">{detalle}</span>}
          </label>
        ))}
      </div>
      {error && <p role="alert" className="mt-1 text-sm text-destructive">{error}</p>}
    </fieldset>
  );
}

export function Tarjeta({ titulo, accion, children }: { titulo?: string; accion?: ReactNode; children: ReactNode }) {
  return (
    <section className="rounded-2xl bg-white p-4 shadow-sm">
      {titulo && (
        <div className="mb-3 flex items-center justify-between gap-2">
          <h2 className="text-lg font-semibold">{titulo}</h2>
          {accion}
        </div>
      )}
      {children}
    </section>
  );
}
