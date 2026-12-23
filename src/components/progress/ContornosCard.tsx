import { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { aNumero, Tarjeta } from '@/components/plan/campos';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { cambiarPlan, usePlan } from '@/hooks/plan';
import { dayNoon, isValidDayKey, type DayKey } from '@/lib/dates';
import { conSigno } from '@/plan/ajuste';
import { CONTORNOS, evolucion, type Contorno } from '@/plan/contornos';

const coma = (n: number) => String(n).replace('.', ',');
const fecha = (d: DayKey) => dayNoon(d).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' });

export function ContornosCard({ hoy }: { hoy: DayKey }) {
  const { plan } = usePlan();
  const [midiendo, setMidiendo] = useState(false);
  if (!plan) return null;
  const filas = CONTORNOS.flatMap((c) => { const e = evolucion(plan.contornos, c.id); return e ? [{ ...c, ...e }] : []; });
  const dias = Object.keys(plan.contornos).sort().reverse();
  const quitar = (dia: DayKey) => cambiarPlan((p) => {
    const contornos = { ...p.contornos };
    delete contornos[dia];
    return { ...p, contornos };
  });
  return (
    <Tarjeta titulo="Otras medidas" accion={<Button variant="outline" size="sm" aria-label="Anotar otras medidas" onClick={() => setMidiendo(true)}><Plus /> Anotar</Button>}>
      {!filas.length ? (
        <p className="text-sm text-muted-foreground">Pecho, brazo, cadera y muslo. Son opcionales: apunta solo las que te interesen, una vez al mes.</p>
      ) : (
        <>
          <dl className="divide-y divide-gray-100 text-sm">
            {filas.map((f) => (
              <div key={f.id} className="flex items-baseline justify-between gap-3 py-2">
                <dt className="font-medium">{f.nombre}</dt>
                <dd className="text-right tabular-nums">
                  <span className="font-semibold">{coma(f.ultima.cm)} cm</span>
                  {f.veces > 1 && <span className="block text-xs text-muted-foreground">{conSigno(f.cambio, 1)} cm desde el {fecha(f.primera.dia)}</span>}
                </dd>
              </div>
            ))}
          </dl>
          <ul className="mt-2 border-t border-gray-100 pt-2 text-sm">
            {dias.slice(0, 3).map((d) => (
              <li key={d} className="flex items-center justify-between gap-2">
                <span className="min-w-0 text-muted-foreground">{fecha(d)}: {CONTORNOS.filter((c) => plan.contornos[d][c.id]).map((c) => `${c.nombre.toLowerCase()} ${coma(plan.contornos[d][c.id]!)}`).join(', ')}</span>
                <button type="button" className="flex h-10 w-10 flex-none items-center justify-center rounded text-muted-foreground hover:bg-red-50 hover:text-destructive" onClick={() => quitar(d)} aria-label={`Eliminar otras medidas del ${fecha(d)}`}><Trash2 className="h-4 w-4" /></button>
              </li>
            ))}
          </ul>
        </>
      )}
      {midiendo && <Medir hoy={hoy} onClose={() => setMidiendo(false)} />}
    </Tarjeta>
  );
}

function Medir({ hoy, onClose }: { hoy: DayKey; onClose: () => void }) {
  const [textos, setTextos] = useState<Partial<Record<Contorno, string>>>({});
  const [dia, setDia] = useState(hoy);
  const valores = CONTORNOS.flatMap((c) => {
    const t = textos[c.id]?.trim();
    if (!t) return [];
    const cm = Math.round((aNumero(t) ?? 0) * 10) / 10;
    return [{ id: c.id, cm, ok: cm >= c.limites[0] && cm <= c.limites[1] }];
  });
  const diaOk = isValidDayKey(dia) && dia <= hoy;
  const listo = diaOk && valores.length > 0 && valores.every((v) => v.ok);
  const guardar = () => {
    if (!listo) return;
    cambiarPlan((p) => ({ ...p, contornos: { ...p.contornos, [dia]: { ...p.contornos[dia], ...Object.fromEntries(valores.map((v) => [v.id, v.cm])) } } }));
    toast.success('Medidas anotadas');
    onClose();
  };
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader className="text-left">
          <DialogTitle>Anotar otras medidas</DialogTitle>
          <DialogDescription>Deja en blanco las que no quieras.</DialogDescription>
        </DialogHeader>
        {CONTORNOS.map((c) => {
          const mal = valores.some((v) => v.id === c.id && !v.ok);
          return (
            <div key={c.id}>
              <div className="flex items-center gap-3">
                <label htmlFor={`contorno-${c.id}`} className="flex-1 font-medium">{c.nombre}</label>
                <Input id={`contorno-${c.id}`} inputMode="decimal" aria-invalid={mal} value={textos[c.id] ?? ''} onChange={(e) => setTextos((t) => ({ ...t, [c.id]: e.target.value }))} className="h-11 w-24 text-center text-base tabular-nums" />
                <span className="text-muted-foreground">cm</span>
              </div>
              <p className="text-xs text-muted-foreground">{c.como}</p>
              {mal && <p role="alert" className="text-sm text-destructive">Entre {c.limites[0]} y {c.limites[1]} cm.</p>}
            </div>
          );
        })}
        <Input type="date" value={dia} max={hoy} aria-label="Día de las medidas" onChange={(e) => setDia(e.target.value)} className="h-11" />
        {!diaOk && <p role="alert" className="text-sm text-destructive">Elige hoy o un día anterior.</p>}
        <Button className="h-12 text-base" onClick={guardar} disabled={!listo}>Guardar</Button>
      </DialogContent>
    </Dialog>
  );
}
