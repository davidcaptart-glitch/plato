import { useMemo, useState } from 'react';
import { Plus, Ruler, Trash2 } from 'lucide-react';
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { useWeights } from '@/hooks/data';
import { cambiarPlan, usePlan } from '@/hooks/plan';
import { dayNoon, isValidDayKey, type DayKey } from '@/lib/dates';
import { num } from '@/lib/nutrition';
import { conSigno } from '@/plan/ajuste';
import { leerCintura, LIMITES_CINTURA, medidas } from '@/plan/cintura';
import { ChartTooltip } from './ChartTooltip';
import { Tile } from './WeightCard';

const LINE = '#2c7a7b';
const coma = (n: number) => String(Math.round(n * 10) / 10).replace('.', ',');
const fecha = (t: number | DayKey, weekday?: 'short') =>
  (typeof t === 'number' ? new Date(t) : dayNoon(t)).toLocaleDateString('es-ES', { weekday, day: 'numeric', month: 'short' });

export function CinturaCard({ hoy }: { hoy: DayKey }) {
  const { plan } = usePlan();
  const { logs } = useWeights(1000);
  const [midiendo, setMidiendo] = useState(false);
  const lista = useMemo(() => medidas(plan?.cintura ?? {}), [plan]);
  const datos = useMemo(() => lista.map((m) => ({ t: dayNoon(m.dia).getTime(), cm: m.cm })), [lista]);
  const lectura = useMemo(() => plan && leerCintura(plan, logs), [plan, logs]);
  if (!plan) return null;
  const quitar = (dia: DayKey) => cambiarPlan((p) => {
    const cintura = { ...p.cintura };
    delete cintura[dia];
    return { ...p, cintura };
  });

  return (
    <section className="rounded-2xl bg-white p-4 shadow-sm">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="flex items-center gap-2 text-lg font-semibold"><Ruler className="h-5 w-5 text-primary" aria-hidden="true" /> Cintura</h2>
        <Button variant="outline" size="sm" aria-label="Anotar cintura" onClick={() => setMidiendo(true)}><Plus /> Anotar</Button>
      </div>
      {!lista.length ? (
        <p className="text-sm text-muted-foreground">Es opcional. Medida cada dos semanas, ayuda a saber si lo que cambia en la báscula es grasa.</p>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-2 text-center">
            <Tile label="Actual" value={`${coma(lista.at(-1)!.cm)} cm`} />
            <Tile label={lectura?.dias ? `En ${lectura.dias} días` : 'Cambio'} value={lectura?.cambio !== undefined ? `${conSigno(lectura.cambio, 1)} cm` : '–'} />
          </div>
          {lectura && <p className="mt-3 text-sm">{lectura.texto}</p>}
          {datos.length > 1 && (
            <div className="mt-4 h-36" role="img" aria-label="Evolución de la cintura">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={datos} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
                  <CartesianGrid vertical={false} stroke="#eef0f2" />
                  <XAxis dataKey="t" type="number" scale="time" domain={['dataMin', 'dataMax']} tickFormatter={(t: number) => fecha(t)} tick={{ fontSize: 11, fill: '#6b7280' }} axisLine={false} tickLine={false} minTickGap={24} />
                  <YAxis domain={['dataMin - 1', 'dataMax + 1']} tickFormatter={coma} tick={{ fontSize: 11, fill: '#6b7280' }} axisLine={false} tickLine={false} width={40} />
                  <Tooltip
                    cursor={{ stroke: '#9ca3af', strokeDasharray: '3 3' }}
                    content={({ active, payload }) => (active && payload?.[0]
                      ? <ChartTooltip title={fecha(payload[0].payload.t, 'short')} rows={[{ label: 'Cintura', value: `${coma(payload[0].payload.cm)} cm`, color: LINE }]} />
                      : null)}
                  />
                  <Line dataKey="cm" stroke={LINE} strokeWidth={2.5} isAnimationActive={false} dot={{ r: 3, fill: LINE, stroke: 'none' }} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}
          <ul className="mt-3 divide-y divide-gray-100 text-sm">
            {lista.slice(-5).reverse().map((m) => (
              <li key={m.dia} className="flex items-center justify-between py-1.5">
                <span className="text-muted-foreground">{fecha(m.dia, 'short')}</span>
                <span className="flex items-center gap-2">
                  <span className="font-medium tabular-nums">{coma(m.cm)} cm</span>
                  <button type="button" className="rounded p-1.5 text-muted-foreground hover:bg-red-50 hover:text-destructive" onClick={() => quitar(m.dia)} aria-label={`Eliminar la medida del ${fecha(m.dia)}`}>
                    <Trash2 className="h-4 w-4" />
                  </button>
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
      {midiendo && <Medir hoy={hoy} ultima={lista.at(-1)?.cm} onClose={() => setMidiendo(false)} />}
    </section>
  );
}

function Medir({ hoy, ultima, onClose }: { hoy: DayKey; ultima?: number; onClose: () => void }) {
  const [texto, setTexto] = useState(ultima ? coma(ultima) : '');
  const [dia, setDia] = useState(hoy);
  const cm = Math.round(num(texto.replace(',', '.')) * 10) / 10;
  const medidaOk = cm >= LIMITES_CINTURA[0] && cm <= LIMITES_CINTURA[1];
  const diaOk = isValidDayKey(dia) && dia <= hoy;
  const guardar = () => {
    if (!medidaOk || !diaOk) return;
    cambiarPlan((p) => ({ ...p, cintura: { ...p.cintura, [dia]: cm } }));
    toast.success(`${coma(cm)} cm anotados`);
    onClose();
  };
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader className="text-left">
          <DialogTitle>Anotar cintura</DialogTitle>
          <DialogDescription>En ayunas y de pie, pasa la cinta a la altura del ombligo. Suelta el aire y mide sin apretar ni meter tripa.</DialogDescription>
        </DialogHeader>
        <div className="flex items-center gap-2">
          <Input inputMode="decimal" value={texto} aria-label="Cintura en centímetros" onChange={(e) => setTexto(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && guardar()} className="h-12 w-32 text-center text-xl font-semibold" onFocus={(e) => e.target.select()} />
          <span className="text-lg text-muted-foreground">cm</span>
        </div>
        {texto !== '' && !medidaOk && <p role="alert" className="text-sm text-destructive">La cintura va en centímetros, entre {LIMITES_CINTURA[0]} y {LIMITES_CINTURA[1]}.</p>}
        <Input type="date" value={dia} max={hoy} aria-label="Día de la medida" onChange={(e) => setDia(e.target.value)} className="h-11" />
        {!diaOk && <p role="alert" className="text-sm text-destructive">Elige hoy o un día anterior.</p>}
        <Button className="h-12 text-base" onClick={guardar} disabled={!medidaOk || !diaOk}>Guardar</Button>
      </DialogContent>
    </Dialog>
  );
}
