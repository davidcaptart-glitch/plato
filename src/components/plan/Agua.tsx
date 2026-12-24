import { useState } from 'react';
import { GlassWater, Milk, Undo2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { cambiarPlan, usePlan } from '@/hooks/plan';
import type { DayKey } from '@/lib/dates';
import { LIMITES_META, litros, metaAgua, sumarAgua } from '@/plan/agua';
import { cargaDe } from '@/plan/calculo';
import { aNumero, aTexto, Tarjeta } from './campos';

export function AguaDia({ dia }: { dia: DayKey }) {
  const { plan } = usePlan();
  const [ultimo, setUltimo] = useState<{ dia: DayKey; ml: number } | null>(null);
  const [cambiando, setCambiando] = useState(false);
  if (!plan) return null;
  const ml = plan.agua[dia] ?? 0;
  const meta = metaAgua(plan);
  const sumar = (n: number) => {
    cambiarPlan((p) => sumarAgua(p, dia, n));
    setUltimo(n > 0 ? { dia, ml: n } : null);
  };
  const quitar = ultimo?.dia === dia ? ultimo.ml : 250;

  return (
    <Tarjeta titulo="Agua" accion={<Button variant="ghost" size="sm" onClick={() => setCambiando(true)}>Cambiar meta</Button>}>
      <p className="tabular-nums" data-testid="agua"><span className="text-2xl font-bold">{litros(ml)}</span>{meta && <span className="text-muted-foreground"> de {litros(meta)}</span>}</p>
      {meta && (
        <div className="mt-2 h-2 overflow-hidden rounded-full bg-gray-100" aria-hidden>
          <div className="h-full rounded-full bg-[#58a5f8]" style={{ width: `${Math.min(100, (ml / meta) * 100)}%` }} />
        </div>
      )}
      <div className="mt-3 flex gap-2">
        <Button variant="outline" className="h-11 flex-auto px-2 max-[389px]:[&_svg]:hidden" onClick={() => sumar(250)}><GlassWater /> Vaso 250 ml</Button>
        <Button variant="outline" className="h-11 flex-auto px-2 max-[389px]:[&_svg]:hidden" onClick={() => sumar(500)}><Milk /> Botella 500 ml</Button>
        <Button variant="outline" className="h-11 w-11 flex-none p-0" disabled={!ml} aria-label={`Quitar ${Math.min(ml, quitar) || quitar} ml de agua`} onClick={() => sumar(-quitar)}><Undo2 /></Button>
      </div>
      {meta && cargaDe(plan, dia).running && <p className="mt-2 text-sm text-muted-foreground">Hoy corres: bebe algo más, según la sed y el calor.</p>}
      {!meta && <p className="mt-2 text-sm text-muted-foreground">Marcaste una condición de salud: pregunta a tu médico cuánto te conviene beber.</p>}
      {cambiando && (
        <CambiarMeta
          actual={plan.aguaMeta}
          onGuardar={(aguaMeta) => { cambiarPlan((p) => ({ ...p, aguaMeta })); setCambiando(false); }}
          onCerrar={() => setCambiando(false)}
        />
      )}
    </Tarjeta>
  );
}

function CambiarMeta({ actual, onGuardar, onCerrar }: { actual?: number; onGuardar: (ml: number | undefined) => void; onCerrar: () => void }) {
  const [texto, setTexto] = useState(actual ? aTexto(actual / 1000) : '');
  const ml = Math.round((aNumero(texto) ?? 0) * 1000);
  const ok = ml >= LIMITES_META[0] && ml <= LIMITES_META[1];
  return (
    <Dialog open onOpenChange={(o) => !o && onCerrar()}>
      <DialogContent>
        <DialogHeader className="text-left">
          <DialogTitle>Meta de agua</DialogTitle>
          <DialogDescription>De partida uso una referencia europea para adultos: unos 2 litros de bebida al día para hombres y 1,6 para mujeres. Es orientativa, no un mínimo.</DialogDescription>
        </DialogHeader>
        <div className="flex items-center gap-2">
          <Input inputMode="decimal" value={texto} placeholder="2" aria-label="Meta de agua en litros" onChange={(e) => setTexto(e.target.value)} className="h-12 w-32 text-center text-xl font-semibold" />
          <span className="text-lg text-muted-foreground">litros</span>
        </div>
        {texto !== '' && !ok && <p role="alert" className="text-sm text-destructive">Entre 0,5 y 5 litros.</p>}
        <Button className="h-12 text-base" disabled={!ok} onClick={() => onGuardar(ml)}>Guardar</Button>
        {actual && <Button variant="ghost" className="h-11" onClick={() => onGuardar(undefined)}>Volver a la de partida</Button>}
      </DialogContent>
    </Dialog>
  );
}

/** Media de los días anotados. No sale si no se usa. */
export function AguaResumen({ dias, hoy }: { dias: DayKey[]; hoy: DayKey }) {
  const { plan } = usePlan();
  const anotados = plan ? dias.filter((d) => d !== hoy && plan.agua[d]) : [];
  if (!plan || !anotados.length) return null;
  const max = Math.max(metaAgua(plan) ?? 0, ...dias.map((d) => plan.agua[d] ?? 0));
  return (
    <Tarjeta titulo="Agua">
      <p className="text-sm tabular-nums">Media de {litros(anotados.reduce((s, d) => s + plan.agua[d], 0) / anotados.length)} en {anotados.length} {anotados.length === 1 ? 'día anotado' : 'días anotados'}.</p>
      <div className="mt-2 flex h-12 items-end gap-px" aria-hidden>
        {dias.map((d) => <span key={d} className={`min-w-0 flex-1 rounded-sm ${plan.agua[d] ? 'bg-[#58a5f8]' : 'bg-gray-100'}`} style={{ height: plan.agua[d] ? `${(plan.agua[d] / max) * 100}%` : '4px' }} />)}
      </div>
    </Tarjeta>
  );
}
