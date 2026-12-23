import { useMemo } from 'react';
import { Tarjeta } from '@/components/plan/campos';
import { useRange } from '@/hooks/data';
import { semanaDe, usePlan } from '@/hooks/plan';
import { formatPrice } from '@/lib/currency';
import { addDays, dayNoon, type DayKey } from '@/lib/dates';
import { cn } from '@/lib/utils';

const corto = (d: DayKey) => dayNoon(d).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' });

/** Lo gastado en las últimas cinco semanas, comparado con el presupuesto. */
export function CosteSemanal({ hoy }: { hoy: DayKey }) {
  const lunes = semanaDe(hoy)[0];
  const { data } = useRange(addDays(lunes, -28), hoy);
  const { plan } = usePlan();
  const presupuesto = plan?.perfil?.presupuestoSemana ?? 0;
  const semanas = useMemo(
    () => [0, 1, 2, 3, 4].map((i) => {
      const ini = addDays(lunes, -7 * i);
      const fin = addDays(ini, 6);
      return { ini, total: (data ?? []).reduce((s, e) => (e.day >= ini && e.day <= fin ? s + e.item.price : s), 0) };
    }).filter((s, i) => i === 0 || s.total > 0),
    [data, lunes],
  );
  const tope = Math.max(presupuesto, ...semanas.map((s) => s.total), 0.01);
  return (
    <Tarjeta titulo="Coste por semana">
      <ul className="space-y-3 text-sm">
        {semanas.map((s, i) => (
          <li key={s.ini}>
            <div className="flex justify-between gap-3">
              <span>{i === 0 ? 'Esta semana' : `Semana del ${corto(s.ini)}`}</span>
              <span className={cn('tabular-nums', presupuesto > 0 && s.total > presupuesto ? 'font-semibold text-destructive' : 'font-medium')}>{formatPrice(s.total, 'EUR')}</span>
            </div>
            <div className="mt-1 h-2 overflow-hidden rounded-full bg-gray-100">
              <div className={cn('h-full rounded-full', presupuesto > 0 && s.total > presupuesto ? 'bg-destructive' : 'bg-primary')} style={{ width: `${(s.total / tope) * 100}%` }} />
            </div>
          </li>
        ))}
      </ul>
      <p className="mt-3 text-xs text-muted-foreground">
        {presupuesto > 0 ? `Tu presupuesto es ${formatPrice(presupuesto, 'EUR')} por semana. ` : ''}Solo suma los alimentos con precio.
      </p>
    </Tarjeta>
  );
}
