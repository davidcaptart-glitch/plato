import { cambiarPlan, usePlan } from '@/hooks/plan';
import type { DayKey } from '@/lib/dates';
import { cn } from '@/lib/utils';
import { tocaPreguntar } from '@/plan/senales';
import type { Sensacion } from '@/plan/tipos';
import { Tarjeta } from './campos';

const ESCALAS = [
  ['hambre', 'Hambre', 'Nada', 'Mucha'],
  ['energia', 'Energía', 'Muy baja', 'Muy alta'],
] as const;

const anotar = (dia: DayKey, clave: keyof Sensacion, valor: number) =>
  cambiarPlan((p) => {
    const actual = p.sensaciones[dia] ?? {};
    // Tocar otra vez el mismo número lo quita.
    const nueva = { ...actual, [clave]: actual[clave] === valor ? undefined : valor };
    return { ...p, sensaciones: { ...p.sensaciones, [dia]: nueva } };
  });

function Escala({ dia, clave, nombre, titulo, min, max }: { dia: DayKey; clave: keyof Sensacion; nombre: string; titulo?: string; min: string; max: string }) {
  const { plan } = usePlan();
  const actual = plan?.sensaciones[dia]?.[clave];
  return (
    <div role="group" aria-label={nombre}>
      <p className="mb-1.5 text-sm font-medium">{titulo ?? nombre}</p>
      <div className="flex gap-1.5">
        {[1, 2, 3, 4, 5].map((v) => (
          <button
            key={v}
            type="button"
            aria-pressed={actual === v}
            aria-label={`${nombre} ${v} de 5`}
            onClick={() => anotar(dia, clave, v)}
            className={cn('h-11 min-w-0 flex-1 rounded-xl border text-sm font-medium tabular-nums', actual === v ? 'border-primary bg-primary text-primary-foreground' : 'border-gray-200 bg-white')}
          >
            {v}
          </button>
        ))}
      </div>
      <p className="mt-1 flex justify-between text-xs text-muted-foreground"><span>{min}</span><span>{max}</span></p>
    </div>
  );
}

export function SensacionesDia({ dia }: { dia: DayKey }) {
  return (
    <Tarjeta titulo="Cómo vas hoy">
      <div className="space-y-4">{ESCALAS.map(([clave, nombre, min, max]) => <Escala key={clave} dia={dia} clave={clave} nombre={nombre} min={min} max={max} />)}</div>
    </Tarjeta>
  );
}

/** Lo que no mide ningún aparato se pregunta, una vez por semana y solo si está en tu objetivo. */
export function PreguntasSemana({ dia }: { dia: DayKey }) {
  const { plan } = usePlan();
  const tocan = plan ? tocaPreguntar(plan, dia) : [];
  if (!tocan.length) return null;
  return (
    <Tarjeta titulo="La pregunta de la semana">
      <div className="space-y-4">{tocan.map(([clave, , pregunta, min, max]) => <Escala key={clave} dia={dia} clave={clave} nombre={clave === 'agilidad' ? 'Agilidad' : 'Elasticidad'} titulo={pregunta} min={min} max={max} />)}</div>
    </Tarjeta>
  );
}

/** Media y evolución de hambre y energía en los días dados. */
export function SensacionesResumen({ dias }: { dias: DayKey[] }) {
  const { plan } = usePlan();
  const hay = dias.some((d) => plan?.sensaciones[d]);
  return (
    <Tarjeta titulo="Hambre y energía">
      {!plan || !hay ? (
        <p className="text-sm text-muted-foreground">Anótalas en Consulta, con un toque. Sirven para no recortar calorías cuando tu cuerpo ya va justo.</p>
      ) : (
        <div className="space-y-4">
          {ESCALAS.map(([clave, nombre]) => {
            const v = dias.map((d) => plan.sensaciones[d]?.[clave]);
            const notas = v.filter((x): x is number => x !== undefined);
            const media = notas.length ? (notas.reduce((a, b) => a + b, 0) / notas.length).toFixed(1).replace('.', ',') : '–';
            return (
              <div key={clave}>
                <div className="flex justify-between text-sm">
                  <span className="font-medium">{nombre}</span>
                  <span className="tabular-nums text-muted-foreground">{media} de 5, en {notas.length} {notas.length === 1 ? 'día' : 'días'}</span>
                </div>
                <div className="mt-1.5 flex h-10 items-end gap-px" aria-hidden>
                  {v.map((x, i) => (
                    <span key={dias[i]} className={cn('min-w-0 flex-1 rounded-sm', x ? 'bg-primary' : 'bg-gray-100')} style={{ height: x ? `${x * 20}%` : '4px' }} />
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </Tarjeta>
  );
}
