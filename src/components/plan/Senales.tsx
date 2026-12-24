import { useMemo } from 'react';
import { AlertTriangle, Check, Circle, Minus } from 'lucide-react';
import { useWeights } from '@/hooks/data';
import { useAvance } from '@/hooks/entrenos';
import { usePlan } from '@/hooks/plan';
import type { DayKey } from '@/lib/dates';
import { cn } from '@/lib/utils';
import { senales, veredicto, type EstadoSenal } from '@/plan/senales';

const ICONO = { bien: Check, igual: Minus, atencion: AlertTriangle, falta: Circle } as const;
const LEE: Record<EstadoSenal, string> = { bien: 'Va bien', igual: 'Sin cambios', atencion: 'Atención', falta: 'Faltan datos' };
const COLOR: Record<EstadoSenal, string> = { bien: 'bg-emerald-50 text-primary', igual: 'bg-gray-100 text-gray-600', atencion: 'bg-amber-50 text-amber-700', falta: 'bg-gray-50 text-gray-400' };

/** El veredicto de la revisión y los datos en los que se apoya. */
export function Revision({ hoy }: { hoy: DayKey }) {
  const { plan } = usePlan();
  const { logs, ready } = useWeights(1000);
  const avance = useAvance();
  const lista = useMemo(() => (plan && ready && avance ? senales(plan, logs, avance.marcas, avance.carreras, hoy) : null), [plan, logs, ready, avance, hoy]);
  if (!plan || !lista) return null;
  const v = veredicto(plan, lista);
  return (
    <section className="rounded-2xl bg-white p-4 shadow-sm" aria-label="Tu revisión" data-testid="revision">
      <p className="text-sm text-muted-foreground">Tu revisión</p>
      <h2 className={cn('text-2xl font-bold tracking-tight', v.tono === 'bien' && 'text-primary', v.tono === 'atencion' && 'text-amber-700')}>{v.titulo}</h2>
      <p className="mt-1">{v.texto}</p>
      <ul className="mt-4 divide-y divide-gray-100 border-t border-gray-100">
        {lista.map((s) => {
          const Icono = ICONO[s.estado];
          return (
            <li key={s.id} className="flex gap-3 py-3">
              <span className={cn('flex h-7 w-7 flex-none items-center justify-center rounded-full', COLOR[s.estado])}><Icono className="h-4 w-4" aria-label={LEE[s.estado]} /></span>
              <div className="min-w-0"><p className="font-medium">{s.nombre}</p><p className="text-sm text-muted-foreground">{s.texto}</p></div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
