import { ALERGENOS, LISTA_ALERGENOS, nombrar, type AlergenosAlimento, type Alergeno } from '@/data/alergenos';
import { cn } from '@/lib/utils';

export const SIN_ALERGENOS: AlergenosAlimento = { contiene: [], trazas: [], completo: false };

const resumen = (a: AlergenosAlimento) =>
  [a.contiene.length && `contiene ${nombrar(a.contiene)}`, a.trazas.length && `trazas de ${nombrar(a.trazas)}`].filter(Boolean).join('; ')
  || (a.completo ? 'no consta ninguno' : 'sin información');

/** Alérgenos de un alimento. Cada toque pasa de nada a «contiene» y a «trazas». */
export function CampoAlergenos({ valor: v, onCambio }: { valor: AlergenosAlimento; onCambio: (v: AlergenosAlimento) => void }) {
  const tocar = (a: Alergeno) => {
    const sin = (l: Alergeno[]) => l.filter((x) => x !== a);
    if (v.contiene.includes(a)) onCambio({ ...v, contiene: sin(v.contiene), trazas: [...v.trazas, a] });
    else if (v.trazas.includes(a)) onCambio({ ...v, trazas: sin(v.trazas) });
    else onCambio({ ...v, contiene: [...v.contiene, a] });
  };
  return (
    <details className="rounded-xl border border-gray-200 p-3">
      <summary className="cursor-pointer text-sm font-semibold">
        Alérgenos <span className="font-normal text-muted-foreground">· {resumen(v)}</span>
      </summary>
      <p className="mb-2 mt-2 text-xs text-muted-foreground">Toca una vez si lo contiene y dos si solo puede llevar trazas.</p>
      <div className="flex flex-wrap gap-1.5">
        {LISTA_ALERGENOS.map((a) => {
          const estado = v.contiene.includes(a) ? 'contiene' : v.trazas.includes(a) ? 'trazas' : null;
          return (
            <button
              key={a}
              type="button"
              aria-label={`${ALERGENOS[a]}: ${estado ?? 'sin marcar'}`}
              onClick={() => tocar(a)}
              className={cn(
                'min-h-10 rounded-full border px-3 text-sm',
                estado === 'contiene' ? 'border-red-700 bg-red-700 text-white' : estado === 'trazas' ? 'border-amber-500 bg-amber-50 text-amber-900' : 'border-gray-200 bg-white',
              )}
            >
              {ALERGENOS[a]}{estado === 'trazas' && ' · trazas'}
            </button>
          );
        })}
      </div>
      <label className="mt-3 flex cursor-pointer items-start gap-2.5 text-sm">
        <input type="checkbox" checked={v.completo} onChange={(e) => onCambio({ ...v, completo: e.target.checked })} className="mt-0.5 h-5 w-5 flex-none accent-primary" />
        He mirado la etiqueta y no declara ningún otro
      </label>
    </details>
  );
}
