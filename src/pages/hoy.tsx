import { useMemo, useState } from 'react';
import { Link } from 'wouter';
import { MessageCircleQuestion, NotebookPen } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { CargaDialog, textoCarga } from '@/components/plan/CargaDialog';
import { AvisoAjuste } from '@/components/plan/AjusteSemanal';
import { AguaDia } from '@/components/plan/Agua';
import { AvisoCintura } from '@/components/plan/AvisoCintura';
import { SensacionesDia } from '@/components/plan/Sensaciones';
import { RepetirAyer } from '@/components/diary/RepetirAyer';
import { Tarjeta } from '@/components/plan/campos';
import { TarjetaEntrenos } from '@/components/plan/TarjetaEntrenos';
import { TarjetaTaper } from '@/components/plan/TarjetaTaper';
import { ResumenDia } from '@/components/plan/ResumenDia';
import { useDay, useRange } from '@/hooks/data';
import { cambiarDia } from '@/hooks/entrenos';
import { semanaDe, useHoy, useObjetivos, usePlan } from '@/hooks/plan';
import { setSelectedDay } from '@/hooks/useSelectedDay';
import { formatPrice } from '@/lib/currency';
import { dayNoon, daysBetween, type DayKey } from '@/lib/dates';
import { cn } from '@/lib/utils';
import { cargaDe, type Paso } from '@/plan/calculo';

const NOMBRE_PASO: Record<Paso['clave'], string> = {
  base: 'Gasto base', running: 'Running', fuerza: 'Fuerza', objetivo: 'Tu objetivo', ajuste: 'Ajuste por tu peso', minimo: 'Mínimo seguro',
};
const fechaLarga = (d: DayKey) => {
  const s = dayNoon(d).toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' });
  return s.charAt(0).toUpperCase() + s.slice(1);
};
const signo = (n: number) => (n < 0 ? `−${Math.abs(n)}` : `+${n}`);

export default function HoyPage() {
  const hoy = useHoy();
  const { plan } = usePlan();
  const semana = useMemo(() => semanaDe(hoy), [hoy]);
  const objetivos = useObjetivos(semana);
  const { view } = useDay(hoy);
  const { data: registros } = useRange(semana[0], hoy);
  const [editando, setEditando] = useState<DayKey | null>(null);

  const o = objetivos?.get(hoy);
  const perfil = plan?.perfil;
  if (!plan || !perfil || !objetivos || !o) return <Skeleton className="h-72 rounded-2xl bg-white/80" />;

  const gastado = (registros ?? []).reduce((s, e) => s + e.item.price, 0);
  const faltan = perfil.fechaMeta ? daysBetween(hoy, perfil.fechaMeta) : -1;
  const maximo = Math.max(...semana.map((d) => objetivos.get(d)!.kcal));

  return (
    <div className="space-y-4">
      <header className="flex items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">{fechaLarga(hoy)}</h1>
          <p className="text-muted-foreground">{textoCarga(cargaDe(plan, hoy))}</p>
        </div>
        <Button variant="outline" onClick={() => setEditando(hoy)}>Cambiar</Button>
      </header>

      {perfil.avisoSalud && (
        <p role="note" className="rounded-2xl border border-amber-300 bg-amber-50 p-3 text-sm">
          Marcaste una condición de salud. Toma estos números como orientación y consúltalos con tu médico o dietista antes de seguirlos.
        </p>
      )}

      <AvisoAjuste hoy={hoy} />
      <TarjetaEntrenos />

      <Tarjeta>
        <ResumenDia objetivo={o} dia={view} />
        <Button asChild className="mt-4 h-12 w-full text-base">
          <Link href="/diary" onClick={() => setSelectedDay(hoy)}><NotebookPen /> Registrar comida</Link>
        </Button>
        <Button asChild variant="outline" className="mt-2 h-12 w-full text-base">
          <Link href="/preguntar"><MessageCircleQuestion /> Pregunta a Plato</Link>
        </Button>
        {view.nutrition.calories === 0 && <RepetirAyer dia={hoy} className="mt-2 h-12 w-full text-base" />}
      </Tarjeta>

      <AguaDia dia={hoy} />
      <SensacionesDia dia={hoy} />
      <AvisoCintura hoy={hoy} />

      <Tarjeta titulo="Por qué estos números">
        <dl className="divide-y divide-gray-100">
          {o.pasos.map((p, i) => (
            <div key={p.clave} className="flex items-baseline justify-between gap-4 py-2">
              <div>
                <dt className="font-medium">{NOMBRE_PASO[p.clave]}</dt>
                <dd className="text-sm text-muted-foreground">{p.texto}</dd>
              </div>
              <dd className="flex-none font-semibold tabular-nums">{i === 0 ? p.kcal : signo(p.kcal)}</dd>
            </div>
          ))}
          <div className="flex justify-between gap-4 pt-3 font-bold">
            <dt>Total de hoy</dt>
            <dd className="tabular-nums">{o.kcal} kcal</dd>
          </div>
        </dl>
        <p className="mt-3 text-sm text-muted-foreground">
          La proteína es la misma todos los días: intenta llegar a {o.proteinaComida} g en cada comida principal. Los hidratos suben cuando corres.
        </p>
        {o.notas.map((n) => <p key={n} className="mt-2 text-sm">{n}</p>)}
      </Tarjeta>

      <Tarjeta titulo="Esta semana">
        <div className="flex items-end gap-1.5">
          {semana.map((d) => {
            const x = objetivos.get(d)!;
            const nombre = dayNoon(d).toLocaleDateString('es-ES', { weekday: 'long' });
            return (
              <button
                key={d}
                type="button"
                onClick={() => setEditando(d)}
                aria-label={`${nombre}: ${x.kcal} kcal, ${textoCarga(cargaDe(plan, d))}`}
                className="group flex min-w-0 flex-1 flex-col items-center gap-1 rounded-lg text-xs"
              >
                <span className="tabular-nums text-muted-foreground">{x.kcal}</span>
                <span className="flex h-20 w-full items-end">
                  <span
                    className={cn('w-full rounded-md', d === hoy ? 'bg-primary' : 'bg-primary/25 group-hover:bg-primary/40')}
                    style={{ height: `${(x.kcal / maximo) * 100}%` }}
                  />
                </span>
                <span className={d === hoy ? 'font-bold text-primary' : ''}>{'LMXJVSD'[semana.indexOf(d)]}</span>
              </button>
            );
          })}
        </div>
        <p className="mt-3 text-sm text-muted-foreground">Toca un día para cambiar solo ese día. La semana tipo está en Ajustes.</p>
      </Tarjeta>

      <TarjetaTaper />

      {(perfil.presupuestoSemana > 0 || faltan >= 0) && (
        <Tarjeta>
          <dl className="space-y-2">
            {perfil.presupuestoSemana > 0 && (
              <div className="flex justify-between gap-4">
                <dt>Gasto registrado esta semana</dt>
                <dd className={cn('flex-none font-semibold tabular-nums', gastado > perfil.presupuestoSemana && 'text-destructive')}>
                  {formatPrice(gastado, 'EUR')} de {formatPrice(perfil.presupuestoSemana, 'EUR')}
                </dd>
              </div>
            )}
            {faltan >= 0 && (
              <div className="flex justify-between gap-4">
                <dt>Hasta tu fecha meta</dt>
                <dd className="font-semibold tabular-nums">{faltan === 0 ? 'Es hoy' : faltan === 1 ? '1 día' : `${faltan} días`}</dd>
              </div>
            )}
          </dl>
        </Tarjeta>
      )}

      {editando && (
        <CargaDialog
          titulo={fechaLarga(editando)}
          descripcion="Solo cambia este día. Tu semana tipo sigue igual."
          carga={cargaDe(plan, editando)}
          onGuardar={(c) => cambiarDia(editando, c)}
          onRestaurar={plan.dias[editando] ? () => cambiarDia(editando, null) : undefined}
          onCerrar={() => setEditando(null)}
        />
      )}
    </div>
  );
}
