import { useRef, useState } from 'react';
import { Link } from 'wouter';
import { ArrowLeft, FileUp } from 'lucide-react';
import { toast } from 'sonner';
import { Tarjeta } from '@/components/plan/campos';
import { textoCarga } from '@/components/plan/CargaDialog';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { recibirSobre, usePropuestas } from '@/hooks/entrenos';
import { cambiarPlan, useHoy, usePlan } from '@/hooks/plan';
import { dayNoon, relativeDayLabel, type DayKey } from '@/lib/dates';
import { reportError } from '@/lib/notify';
import { sumarDias } from '@/plan/ajuste';
import type { Carga } from '@/plan/tipos';
import type { Sobre } from '@/suite/buzon';
import { ATRAS, leerEntrenos, leerGarmin, responder, type Entreno, type Origen, type Propuesta } from '@/suite/entrenos';

const APP: Record<Origen, string> = { dominada: 'Dominada', zancada: 'Zancada', garmin: 'Garmin' };
const nombreDia = (d: DayKey, hoy: DayKey) => {
  const s = relativeDayLabel(d, hoy) ?? dayNoon(d).toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'short' });
  return s.charAt(0).toUpperCase() + s.slice(1);
};
const plural = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`;
const texto = (c: Carga) => [
  c.running && textoCarga({ running: c.running, fuerza: null }) + (c.running.kcalReloj && c.running.km > 0 ? ` (${c.running.kcalReloj} kcal del reloj)` : ''),
  c.fuerza && `${textoCarga({ running: null, fuerza: c.fuerza })}, intensidad ${c.fuerza.intensidad}`,
].filter(Boolean).join(' + ') || 'Descanso';

export default function EntrenosPage() {
  const hoy = useHoy();
  const { plan } = usePlan();
  const [garmin, setGarmin] = useState<Entreno[]>([]);
  const propuestas = usePropuestas(garmin);
  const [aviso, setAviso] = useState('');
  const input = useRef<HTMLInputElement>(null);

  const contestar = (ps: Propuesta[], aceptar: boolean) => {
    const fechas = new Set(ps.map((p) => p.fecha));
    const antesGarmin = garmin;
    const diasAntes = plan?.dias ?? {};
    cambiarPlan((p) => responder(p, ps, aceptar));
    setGarmin((g) => g.filter((e) => !fechas.has(e.fecha)));
    toast.success(aceptar ? `${plural(ps.length, 'día cambiado', 'días cambiados')} en tu plan` : 'Se queda como estaba', {
      action: {
        label: 'Deshacer',
        onClick: () => {
          cambiarPlan((p) => {
            const dias = { ...p.dias };
            for (const f of aceptar ? fechas : []) {
              if (diasAntes[f]) dias[f] = diasAntes[f];
              else delete dias[f]; // venía de la semana tipo
            }
            const claves = new Set(ps.flatMap((x) => x.claves));
            return { ...p, dias, entrenosVistos: p.entrenosVistos.filter((c) => !claves.has(c)) };
          });
          setGarmin(antesGarmin);
        },
      },
    });
  };

  const abrir = async (f: File | undefined) => {
    if (!f) return;
    setAviso('');
    try {
      const t = await f.text();
      let sobre: unknown = null;
      try { sobre = JSON.parse(t); } catch { /* será un CSV */ }
      if (sobre) {
        const es = leerEntrenos(sobre);
        if (!es) return setAviso('Ese archivo no es de entrenos de Dominada ni de Zancada.');
        await recibirSobre(sobre as Sobre<unknown>);
        return setAviso(`Leídos ${plural(es.length, 'entreno', 'entrenos')}. Los que cambian algo están arriba.`);
      }
      const g = leerGarmin(t);
      if (!g) return setAviso('No reconozco ese archivo. Tiene que ser la lista de actividades de Garmin Connect en CSV.');
      const recientes = g.entrenos.filter((e) => e.fecha >= sumarDias(hoy, -ATRAS) && e.fecha <= hoy);
      setGarmin(recientes);
      const viejos = g.entrenos.length - recientes.length;
      setAviso([
        recientes.length ? `Leídos ${plural(recientes.length, 'entreno', 'entrenos')} de las últimas tres semanas. Los que cambian algo están arriba.` : 'No hay running ni fuerza de las últimas tres semanas.',
        viejos && `${plural(viejos, 'es más antiguo y ya no cambia', 'son más antiguos y ya no cambian')} tu plan.`,
        g.otros && `${plural(g.otros, 'actividad es', 'actividades son')} de otro deporte, que Plato aún no cuenta.`,
        g.dudosas && `En ${plural(g.dudosas, 'actividad', 'actividades')} faltan datos o no entiendo la fecha.`,
      ].filter(Boolean).join(' '));
    } catch (e) {
      reportError(e, 'No se ha podido abrir el archivo');
    }
  };

  return (
    <div className="space-y-4">
      <Link href="/" className="inline-flex min-h-11 items-center gap-1.5 text-sm font-medium text-primary"><ArrowLeft className="h-4 w-4" aria-hidden="true" /> Hoy</Link>
      <header>
        <h1 className="text-2xl font-bold tracking-tight">Entrenos</h1>
        <p className="text-muted-foreground">Lo que entrenas de verdad, para que tus calorías lo tengan en cuenta.</p>
      </header>

      {!propuestas ? <Skeleton className="h-40 rounded-2xl bg-white/80" /> : propuestas.length === 0 ? (
        <Tarjeta><p className="text-sm">Nada por revisar. Tu plan coincide con lo que ha llegado.</p></Tarjeta>
      ) : (
        <Tarjeta titulo={plural(propuestas.length, 'día no coincide', 'días no coinciden')}>
          <ul className="divide-y divide-gray-100">
            {propuestas.map((p) => (
              <li key={p.fecha} className="py-3 first:pt-0">
                <p className="font-semibold">{nombreDia(p.fecha, hoy)}</p>
                <p className="text-sm">{p.origenes.map((o) => APP[o]).join(' y ')}{p.hecho ? '' : ' (previsto)'}: <strong>{texto(p.despues)}</strong></p>
                <p className="text-sm text-muted-foreground">En tu plan: {texto(p.antes)}</p>
                <div className="mt-2 flex gap-2">
                  <Button variant="outline" className="h-11" aria-label={`Usar: ${nombreDia(p.fecha, hoy)}`} onClick={() => contestar([p], true)}>Usar</Button>
                  <Button variant="ghost" className="h-11" aria-label={`Dejar como está: ${nombreDia(p.fecha, hoy)}`} onClick={() => contestar([p], false)}>Dejar como está</Button>
                </div>
              </li>
            ))}
          </ul>
          {propuestas.length > 1 && <Button className="mt-3 h-12 w-full text-base" onClick={() => contestar(propuestas, true)}>Usar todos</Button>}
        </Tarjeta>
      )}

      <Tarjeta titulo="Traer de Garmin">
        <ol className="list-decimal space-y-1 pl-5 text-sm">
          <li>Entra en Garmin Connect desde el navegador, no desde la app.</li>
          <li>Abre la lista de todas las actividades y elige «Exportar CSV».</li>
          <li>Abre aquí ese archivo.</li>
        </ol>
        <p className="mt-2 text-sm text-muted-foreground">Uso los kilómetros, las kcal del reloj y los minutos de fuerza. La distancia tiene que estar en kilómetros. Garmin no dice si fue suave o duro: mantengo lo que tenías y puedes cambiarlo en Hoy.</p>
        <input ref={input} type="file" accept=".csv,.json,text/csv,text/comma-separated-values,application/vnd.ms-excel,application/json" className="hidden" aria-label="Archivo de entrenos" onChange={(e) => { void abrir(e.target.files?.[0]); e.target.value = ''; }} />
        <Button variant="outline" className="mt-3 h-11" onClick={() => input.current?.click()}><FileUp /> Abrir archivo</Button>
        <p role="status" className="mt-2 text-sm empty:hidden">{aviso}</p>
      </Tarjeta>

      <Tarjeta titulo="Dominada y Zancada">
        <p className="text-sm">Plato ya sabe leer sus entrenos. Aparecerán aquí cuando esas apps empiecen a enviarlos, y nada cambia sin tu permiso.</p>
        <p className="mt-2 text-sm text-muted-foreground">Plato les deja un solo dato: qué días comes menos de lo que gastas. Ni tu peso ni tus calorías. Si usas otro móvil, abre su archivo con el botón de arriba.</p>
      </Tarjeta>
    </div>
  );
}
