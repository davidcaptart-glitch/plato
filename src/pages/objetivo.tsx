import { useState } from 'react';
import { Link, useLocation } from 'wouter';
import { ArrowLeft } from 'lucide-react';
import { toast } from 'sonner';
import { ObjetivoEditor } from '@/components/plan/ObjetivoEditor';
import { borradorDe, perfilDe, type Borrador, type Errores } from '@/components/plan/perfil';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useWeights } from '@/hooks/data';
import { guardarPlan, semanaDe, useHoy, usePlan } from '@/hooks/plan';
import { background } from '@/lib/notify';
import { erroresPerfil, objetivoDe } from '@/plan/calculo';
import { extraDe, metasDe } from '@/plan/metas';
import type { Perfil, Plan } from '@/plan/tipos';

export default function ObjetivoPage() {
  const { plan } = usePlan();
  if (!plan?.perfil) return <Skeleton className="h-72 rounded-2xl bg-white/80" />;
  return <Objetivo plan={plan} perfil={plan.perfil} />;
}

function Objetivo({ plan, perfil }: { plan: Plan; perfil: Perfil }) {
  const hoy = useHoy();
  const [, ir] = useLocation();
  const { logs } = useWeights(1000);
  const [b, setB] = useState<Borrador>(() => ({ ...borradorDe(perfil), metas: metasDe(perfil) }));
  const [errores, setErrores] = useState<Errores>({});

  const nuevo = { ...perfilDe(b, perfil), pesoKg: perfil.pesoKg } as Perfil;
  const media = (p: Perfil) => {
    const dias = semanaDe(hoy).map((d) => objetivoDe({ ...plan, perfil: p }, p, d, logs));
    return { kcal: Math.round(dias.reduce((s, o) => s + o.kcal, 0) / 70) * 10, proteina: dias[0].proteina, notas: [...new Set(dias.flatMap((o) => o.notas.filter((n) => n.startsWith('No aplico'))))] };
  };
  const sera = b.metas.length ? media(nuevo) : null;

  const guardar = () => {
    const e: Errores = { ...erroresPerfil(nuevo, hoy), ...(b.metas.length ? {} : { objetivo: 'Elige al menos una meta.' }) };
    setErrores(e);
    if (Object.keys(e).length) return void toast.error('Revisa los campos marcados');
    // Retocar la frase no empieza otra etapa; cambiar las metas, sí.
    const mismo = !!perfil.metaDesde && JSON.stringify(perfil.metas) === JSON.stringify(nuevo.metas);
    // Si cambia el ritmo de peso que se busca, la revisión de las calorías empieza de cero.
    const ritmo = nuevo.objetivo !== perfil.objetivo || extraDe(nuevo) !== extraDe(perfil);
    background(guardarPlan({ ...plan, perfil: { ...nuevo, metaDesde: mismo ? perfil.metaDesde : hoy }, ...(ritmo ? { desde: hoy } : {}) }));
    toast.success(mismo ? 'Guardado' : 'Objetivo en marcha');
    ir('/');
  };

  return (
    <div className="space-y-4">
      <Link href="/" className="-ml-1 inline-flex min-h-11 items-center gap-1 text-sm font-medium text-primary"><ArrowLeft className="h-4 w-4" aria-hidden="true" /> Consulta</Link>
      <header>
        <h1 className="text-2xl font-bold tracking-tight">Tu objetivo</h1>
        <p className="text-muted-foreground">Lo preparamos juntos. Puedes juntar varias metas.</p>
      </header>
      <section className="rounded-2xl bg-white p-4 shadow-sm">
        <ObjetivoEditor b={b} set={(c) => setB((x) => ({ ...x, ...c }))} e={errores} />
        {sera && (
          <div className="mt-4 border-t border-gray-100 pt-4 text-sm">
            <p>Con tu semana de entrenos son unas <strong>{sera.kcal.toLocaleString('es-ES', { useGrouping: true })} kcal al día</strong> de media y <strong>{sera.proteina} g de proteína</strong>.</p>
            {sera.notas.map((n) => <p key={n} className="mt-2">{n}</p>)}
          </div>
        )}
        <Button className="mt-4 h-12 w-full text-base" onClick={guardar}>{perfil.metaDesde ? 'Guardar objetivo' : 'Empezar con este objetivo'}</Button>
      </section>
    </div>
  );
}
