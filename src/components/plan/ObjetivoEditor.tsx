import { useId, useState } from 'react';
import { Check } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';
import { alternarMeta, entenderMeta, estrategia, MAX_METAS, METAS, tituloMetas } from '@/plan/metas';
import type { Meta } from '@/plan/tipos';
import { Campo } from './campos';
import type { Borrador, Errores } from './perfil';

interface Props { b: Borrador; set: (cambio: Partial<Borrador>) => void; e: Errores }

/** El objetivo se desarrolla como en una consulta: lo cuentas, eliges metas y Plato propone. */
export function ObjetivoEditor({ b, set, e }: Props) {
  const id = useId();
  const [aviso, setAviso] = useState('');
  const elegir = (m: Meta) => {
    const r = alternarMeta(b.metas, m);
    set({ metas: r.metas });
    setAviso(r.aviso ?? '');
  };
  const entender = () => {
    const metas = entenderMeta(b.metaTexto);
    if (!metas.length) return setAviso('No he reconocido ninguna meta en esa frase. Elígelas tú en la lista.');
    set({ metas });
    setAviso('');
    toast.success(`He entendido: ${tituloMetas(metas).toLowerCase()}`);
  };
  return (
    <div className="space-y-5">
      <div>
        <label htmlFor={id} className="mb-1 block text-sm font-medium">Cuéntame qué quieres conseguir (opcional)</label>
        <Textarea id={id} rows={2} maxLength={300} value={b.metaTexto} placeholder="Quiero estar ágil pero con algo de músculo" onChange={(x) => set({ metaTexto: x.target.value })} className="text-base" />
        {b.metaTexto.trim() && <Button variant="outline" className="mt-2 h-11" onClick={entender}>Buscar mis metas en la frase</Button>}
      </div>

      <fieldset>
        <legend className="mb-1.5 text-sm font-medium">Tus metas, hasta {MAX_METAS}</legend>
        <div className="grid gap-2 min-[360px]:grid-cols-2">
          {METAS.map(([m, nombre, detalle]) => {
            const on = b.metas.includes(m);
            return (
              <button
                key={m}
                type="button"
                aria-pressed={on}
                onClick={() => elegir(m)}
                className={cn('relative flex min-h-16 flex-col rounded-xl border px-3 py-2.5 text-left text-sm transition-colors', on ? 'border-primary bg-primary/10 text-primary' : 'border-gray-200 bg-white')}
              >
                <span className="block pr-5 font-medium">{nombre}</span>
                <span className="block text-muted-foreground">{detalle}</span>
                {on && <Check className="absolute right-2.5 top-3 h-4 w-4" aria-hidden="true" />}
              </button>
            );
          })}
        </div>
        <p role="status" className="mt-2 text-sm empty:hidden">{aviso}</p>
        {e.objetivo && !b.metas.length && <p role="alert" className="mt-1 text-sm text-destructive">{e.objetivo}</p>}
      </fieldset>

      {b.metas.length > 0 && <Propuesta metas={b.metas} />}

      <div className="grid gap-3 min-[400px]:grid-cols-2">
        <Campo etiqueta="Peso meta (opcional)" unidad="kg" valor={b.pesoObjetivoKg} onCambio={(pesoObjetivoKg) => set({ pesoObjetivoKg })} error={e.pesoObjetivoKg} />
        <Campo etiqueta="Fecha meta (opcional)" tipo="date" valor={b.fechaMeta} onCambio={(fechaMeta) => set({ fechaMeta })} error={e.fechaMeta} />
      </div>
      <p className="text-sm text-muted-foreground">Sin fecha, trabajamos doce semanas y lo revisamos.</p>
    </div>
  );
}

export function Propuesta({ metas }: { metas: readonly Meta[] }) {
  const x = estrategia(metas);
  return (
    <section className="rounded-2xl bg-emerald-50 p-4 text-sm" aria-label="Mi propuesta" data-testid="propuesta">
      <p className="text-muted-foreground">Mi propuesta</p>
      <h2 className="text-lg font-semibold">{tituloMetas(metas)}</h2>
      <dl className="mt-3 space-y-3">
        <div><dt className="font-medium">Qué comerás</dt><dd>{x.energia}</dd></div>
        <div><dt className="font-medium">Qué debería pasar</dt><dd>{x.esperado}</dd></div>
        <div><dt className="font-medium">En qué me fijaré</dt><dd><ul className="list-disc pl-5">{x.miro.map((m) => <li key={m}>{m}</li>)}</ul></dd></div>
        <div><dt className="font-medium">Cuándo lo cambiaremos</dt><dd>{x.aviso}</dd></div>
      </dl>
      {x.ademas && <p className="mt-3 border-t border-emerald-200 pt-3">{x.ademas}</p>}
    </section>
  );
}
