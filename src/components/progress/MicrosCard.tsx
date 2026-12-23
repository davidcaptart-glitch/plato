import { useMemo } from 'react';
import { Tarjeta } from '@/components/plan/campos';
import type { Entry } from '@/data/types';
import type { DayKey } from '@/lib/dates';
import { COBERTURA_MIN, resumirMicros } from '@/plan/micros';

const DIAS_MIN = 3;
const cifra = (n: number) => n.toLocaleString('es-ES', { maximumFractionDigits: n < 10 ? 1 : 0 });

export function MicrosCard({ registros, hoy }: { registros: Entry[]; hoy: DayKey }) {
  const { micros, dias } = useMemo(() => {
    const pasados = registros.filter((e) => e.day !== hoy);
    const n = new Set(pasados.map((e) => e.day)).size;
    return { dias: n, micros: resumirMicros(pasados.map((e) => e.item), n) };
  }, [registros, hoy]);
  const conDatos = micros.filter((m) => m.cobertura >= COBERTURA_MIN);
  const sinDatos = micros.filter((m) => m.cobertura < COBERTURA_MIN);
  const maxima = Math.round(Math.max(...micros.map((m) => m.cobertura)) * 100);
  return (
    <Tarjeta titulo="Vitaminas y minerales">
      {dias < DIAS_MIN ? (
        <p className="text-sm text-muted-foreground">Con {DIAS_MIN} días registrados verás una media. Solo cuentan los alimentos genéricos: los envasados casi nunca traen estos datos.</p>
      ) : !conDatos.length ? (
        <p className="text-sm text-muted-foreground">Solo el {maxima} % de tus calorías viene de alimentos con estos datos. Es poco para darte una cifra: usa más alimentos genéricos al registrar.</p>
      ) : (
        <>
          <p className="mb-3 text-sm text-muted-foreground">Media de {dias} días. Como mínimo comes esto: falta lo que no trae el dato.</p>
          <ul className="space-y-2.5">
            {conDatos.map((m) => (
              <li key={m.nombre} className="text-sm">
                <div className="flex justify-between gap-3">
                  <span className="font-medium">{m.nombre}</span>
                  <span className="tabular-nums">{m.cobertura < 0.995 && '≥ '}{cifra(m.media)} {m.unidad} <span className="text-muted-foreground">de {cifra(m.referencia)}</span></span>
                </div>
                <div className="mt-1 h-2 overflow-hidden rounded-full bg-gray-100" aria-hidden>
                  <div className="h-full rounded-full bg-primary" style={{ width: `${Math.min(100, (m.media / m.referencia) * 100)}%` }} />
                </div>
              </li>
            ))}
          </ul>
          {sinDatos.length > 0 && <p className="mt-3 text-sm">Sin datos suficientes: {sinDatos.map((m) => m.nombre.toLowerCase()).join(', ')}.</p>}
          <p className="mt-3 text-xs text-muted-foreground">
            Cubre hasta el {maxima} % de tus calorías. La referencia es la de las etiquetas de la UE para adultos; tu necesidad puede ser otra. Un valor bajo no significa que tengas una carencia: no tomes suplementos por esto sin consultarlo.
          </p>
        </>
      )}
    </Tarjeta>
  );
}
