import { Link } from 'wouter';
import { MessageCircleQuestion, Scale, Settings } from 'lucide-react';
import { RevisionSemanal } from '@/components/plan/AjusteSemanal';
import { AvisoCintura } from '@/components/plan/AvisoCintura';
import { CerrarDia } from '@/components/plan/CerrarDia';
import { PreguntasSemana, SensacionesDia } from '@/components/plan/Sensaciones';
import { Revision } from '@/components/plan/Senales';
import { TarjetaEntrenos } from '@/components/plan/TarjetaEntrenos';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useWeights } from '@/hooks/data';
import { useHoy, usePlan } from '@/hooks/plan';
import { dayNoon, type DayKey } from '@/lib/dates';
import { diasEntre, tendenciaPeso } from '@/plan/ajuste';
import { metasDe, semanaObjetivo, tituloMetas } from '@/plan/metas';
import type { Perfil } from '@/plan/tipos';

const DIAS_SIN_PESO = 4;

/** Como ir al nutricionista: tu objetivo, cómo vas y qué falta para la próxima revisión. */
export default function ConsultaPage() {
  const hoy = useHoy();
  const { plan } = usePlan();
  const perfil = plan?.perfil;
  if (!plan || !perfil) return <Skeleton className="h-72 rounded-2xl bg-white/80" />;
  const fecha = dayNoon(hoy).toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' });
  return (
    <div className="space-y-4">
      <header className="flex items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Consulta</h1>
          <p className="text-muted-foreground">{fecha.charAt(0).toUpperCase() + fecha.slice(1)}</p>
        </div>
        <Button asChild variant="outline" className="h-11 w-11 flex-none p-0"><Link href="/ajustes" aria-label="Ajustes"><Settings aria-hidden="true" /></Link></Button>
      </header>

      {perfil.avisoSalud && (
        <p role="note" className="rounded-2xl border border-amber-300 bg-amber-50 p-3 text-sm">
          Marcaste una condición de salud. Toma estos números como orientación y consúltalos con tu médico o dietista antes de seguirlos.
        </p>
      )}

      <TuObjetivo perfil={perfil} hoy={hoy} />
      <CerrarDia hoy={hoy} />
      <PreguntasSemana dia={hoy} />
      <Revision hoy={hoy} />
      <RevisionSemanal hoy={hoy} />

      <h2 className="pt-2 text-lg font-semibold">Para la próxima revisión</h2>
      <TocaPesarse hoy={hoy} />
      <AvisoCintura hoy={hoy} />
      <TarjetaEntrenos />
      <SensacionesDia dia={hoy} />

      <Button asChild variant="outline" className="h-12 w-full bg-white text-base">
        <Link href="/preguntar"><MessageCircleQuestion /> Pregunta a Plato</Link>
      </Button>
    </div>
  );
}

function TuObjetivo({ perfil, hoy }: { perfil: Perfil; hoy: DayKey }) {
  const s = semanaObjetivo(perfil, hoy);
  return (
    <section className="rounded-2xl bg-primary p-5 text-primary-foreground shadow-sm" aria-label="Tu objetivo">
      <p className="text-sm">Tu objetivo</p>
      <p className="mt-0.5 text-2xl font-bold leading-tight tracking-tight [text-wrap:balance]" data-testid="objetivo">{tituloMetas(metasDe(perfil))}</p>
      {perfil.metaTexto && <p className="mt-1.5 text-sm">«{perfil.metaTexto}»</p>}
      {s ? (
        <div className="mt-4">
          <p className="text-sm font-medium tabular-nums">{s.acabado ? `Has completado las ${s.de} semanas. Toca hablar del siguiente.` : `Semana ${s.semana} de ${s.de}`}</p>
          <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-white/30" aria-hidden="true"><div className="h-full rounded-full bg-white" style={{ width: `${s.acabado ? 100 : (s.semana / s.de) * 100}%` }} /></div>
        </div>
      ) : <p className="mt-3 text-sm">Ahora puedes juntar varias metas, como estar ágil y ganar algo de músculo.</p>}
      <Button asChild variant="outline" className="mt-4 h-11 w-full border-0 bg-white text-primary hover:bg-white/90 hover:text-primary">
        <Link href="/objetivo">{!s ? 'Preparar mi objetivo' : s.acabado ? 'Preparar el siguiente objetivo' : 'Ver o cambiar'}</Link>
      </Button>
    </section>
  );
}

function TocaPesarse({ hoy }: { hoy: DayKey }) {
  const { logs, ready } = useWeights(1000);
  const ultimo = tendenciaPeso(logs).at(-1);
  if (!ready || !ultimo) return null;
  const dias = diasEntre(ultimo.dia, hoy);
  if (dias < DIAS_SIN_PESO) return null;
  return (
    <Link href="/datos" className="flex items-center gap-3 rounded-2xl bg-white p-4 shadow-sm">
      <span className="flex h-10 w-10 flex-none items-center justify-center rounded-xl bg-primary/10 text-primary"><Scale className="h-5 w-5" aria-hidden="true" /></span>
      <span><span className="block font-semibold">Toca pesarte</span><span className="block text-sm text-muted-foreground">Han pasado {dias} días. Mejor al levantarte, antes de desayunar.</span></span>
    </Link>
  );
}
