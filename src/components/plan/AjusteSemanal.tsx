import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { cambiarPlan, useEvaluacion, usePlan } from '@/hooks/plan';
import { formatDayShort, type DayKey } from '@/lib/dates';
import { conSigno, MINIMOS, type Evaluacion } from '@/plan/ajuste';
import { ajusteEn } from '@/plan/calculo';
import { Tarjeta } from './campos';

function responder(e: Evaluacion, hoy: DayKey, aceptado: boolean) {
  cambiarPlan((p) => ({ ...p, ajustes: [...p.ajustes, { fecha: hoy, kcal: e.cambio!, aceptado, motivo: e.texto }] }));
  toast.success(aceptado ? 'Cambio aplicado desde hoy' : 'Descartado: tus calorías siguen igual');
}

function Propuesta({ e, hoy }: { e: Evaluacion; hoy: DayKey }) {
  return (
    <div className="mt-4 flex gap-2">
      <Button className="h-11 flex-1" onClick={() => responder(e, hoy, true)}>Aceptar</Button>
      <Button variant="outline" className="h-11 flex-1" onClick={() => responder(e, hoy, false)}>Descartar</Button>
    </div>
  );
}

/** En Hoy solo aparece si hay algo que decidir. */
export function AvisoAjuste({ hoy }: { hoy: DayKey }) {
  const e = useEvaluacion(hoy);
  if (e?.estado !== 'propuesta') return null;
  return (
    <section className="rounded-2xl border-2 border-primary bg-white p-4 shadow-sm" aria-label="Propuesta de ajuste">
      <h2 className="text-lg font-semibold">{e.titulo}</h2>
      <p className="mt-1 text-sm">{e.texto}</p>
      <Propuesta e={e} hoy={hoy} />
    </section>
  );
}

export function RevisionSemanal({ hoy }: { hoy: DayKey }) {
  const { plan } = usePlan();
  const e = useEvaluacion(hoy);
  if (!e || !plan) return null;
  const total = ajusteEn(plan, hoy);
  const { datos } = e;
  return (
    <Tarjeta titulo="¿Funcionan tus calorías?">
      <p className="font-medium">{e.titulo}</p>
      <p className="mt-1 text-sm">{e.texto}</p>
      {e.estado === 'faltan' && (
        <ul className="mt-3 space-y-2 text-sm">
          <Falta texto="Días desde que empezaste a registrar" hay={datos.dias} min={MINIMOS.dias} />
          <Falta texto="Días con la comida completa" hay={datos.comida} min={datos.comidaMin} />
          <Falta texto="Días con pesaje" hay={datos.pesajes} min={MINIMOS.pesajes} />
        </ul>
      )}
      {e.gasto !== undefined && (
        <dl className="mt-3 flex justify-between gap-4 border-t border-gray-100 pt-3 text-sm">
          <dt className="text-muted-foreground">Gasto medio real, según tu peso y lo que comes</dt>
          <dd className="flex-none font-semibold tabular-nums">{e.gasto} kcal</dd>
        </dl>
      )}
      {e.estado === 'propuesta' && <Propuesta e={e} hoy={hoy} />}
      {plan.ajustes.length > 0 && (
        <details className="mt-3 border-t border-gray-100 pt-3 text-sm">
          <summary className="cursor-pointer font-medium">Cambios anteriores (ahora: {conSigno(total, 0)} kcal)</summary>
          <ul className="mt-2 space-y-3">
            {[...plan.ajustes].reverse().map((a, i) => (
              <li key={i}>
                <p className="flex justify-between gap-3">
                  <span>{formatDayShort(a.fecha)}, {a.aceptado ? 'aplicado' : 'descartado'}</span>
                  <span className="font-medium tabular-nums">{conSigno(a.kcal, 0)} kcal</span>
                </p>
                <p className="text-muted-foreground">{a.motivo}</p>
              </li>
            ))}
          </ul>
          {total !== 0 && (
            <Button
              variant="outline"
              size="sm"
              className="mt-3"
              onClick={() => {
                cambiarPlan((p) => ({ ...p, ajustes: [...p.ajustes, { fecha: hoy, kcal: -ajusteEn(p, hoy), aceptado: true, motivo: 'Quitaste los cambios anteriores.' }] }));
                toast.success('Vuelves al cálculo de partida');
              }}
            >
              Quitar los cambios
            </Button>
          )}
        </details>
      )}
    </Tarjeta>
  );
}

function Falta({ texto, hay, min }: { texto: string; hay: number; min: number }) {
  return (
    <li>
      <div className="flex justify-between gap-3">
        <span>{texto}</span>
        <span className="flex-none tabular-nums text-muted-foreground">{Math.min(hay, min)} de {min}</span>
      </div>
      <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-gray-100">
        <div className="h-full rounded-full bg-primary" style={{ width: `${Math.min(100, (hay / min) * 100)}%` }} />
      </div>
    </li>
  );
}
