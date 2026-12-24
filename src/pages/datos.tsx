import { useMemo } from 'react';
import { Link } from 'wouter';
import { ChevronRight, Plus } from 'lucide-react';
import { ContornosCard } from '@/components/progress/ContornosCard';
import { CinturaCard } from '@/components/progress/CinturaCard';
import { WeightCard } from '@/components/progress/WeightCard';
import { Tarjeta } from '@/components/plan/campos';
import { Button } from '@/components/ui/button';
import { useRange } from '@/hooks/data';
import { useAvance } from '@/hooks/entrenos';
import { useHoy, useObjetivos, usePlan } from '@/hooks/plan';
import { useTaper } from '@/hooks/suite';
import { setSelectedDay } from '@/hooks/useSelectedDay';
import { formatPrice } from '@/lib/currency';
import { addDays, dayNoon, todayKey, type DayKey } from '@/lib/dates';
import { cargaDe } from '@/plan/calculo';
import type { Plan } from '@/plan/tipos';
import { sinCerrar } from '@/suite/comido';
import type { Entreno } from '@/suite/entrenos';

const num = (n: number) => String(Math.round(n * 10) / 10).replace('.', ',');

/** Todo lo que Plato sabe de ti: cuerpo, deporte, comida y compra. */
export default function DatosPage() {
  const hoy = useHoy();
  return (
    <div className="space-y-4">
      <header>
        <h1 className="text-2xl font-bold tracking-tight">Mis datos</h1>
        <p className="text-muted-foreground">Lo que sé de ti. Con esto preparo tu plan.</p>
      </header>
      <WeightCard />
      <CinturaCard hoy={hoy} />
      <Deporte hoy={hoy} />
      <Comida hoy={hoy} />
      <Compra />
      <ContornosCard hoy={hoy} />
    </div>
  );
}

const APPS = [['dominada', 'Dominada'], ['zancada', 'Zancada'], ['boxe', 'Box-E']] as const;
/** Lo entrenado en siete días. Lo que llega de las apps manda; si no hay apps, la semana puesta a mano. */
function entrenado(plan: Plan, hechos: readonly Entreno[], dias: DayKey[]) {
  const t = { km: 0, carreras: 0, fuerza: 0, minutos: 0, boxeo: 0, minutosBoxeo: 0 };
  // Por deporte: que llegue boxeo de Box-E no borra las carreras que solo están en la semana puesta a mano.
  const llega = { running: hechos.some((e) => e.running), fuerza: hechos.some((e) => e.fuerza), boxeo: hechos.some((e) => e.boxeo) };
  for (const d of dias) {
    const suyos = hechos.filter((e) => e.fecha === d);
    const c = cargaDe(plan, d);
    const aMano = (k: keyof typeof llega) => !llega[k] || (!suyos.length && !!plan.dias[d]);
    for (const e of [...suyos, { running: aMano('running') ? c.running : null, fuerza: aMano('fuerza') ? c.fuerza : null, boxeo: aMano('boxeo') ? c.boxeo : undefined }]) {
      if (e.running) { t.km += e.running.km; t.carreras++; }
      if (e.fuerza) { t.minutos += e.fuerza.minutos; t.fuerza++; }
      if (e.boxeo) { t.minutosBoxeo += e.boxeo.minutos; t.boxeo++; }
    }
  }
  return { ...t, apps: APPS.filter(([o]) => hechos.some((e) => e.origen === o)).map(([, n]) => n) };
}

function Deporte({ hoy }: { hoy: DayKey }) {
  const { plan } = usePlan();
  const avance = useAvance();
  const dias = useMemo(() => Array.from({ length: 7 }, (_, i) => addDays(hoy, -i)), [hoy]);
  if (!plan || !avance) return null;
  const t = entrenado(plan, avance.hechos, dias);
  return (
    <Tarjeta titulo="Deporte, últimos 7 días">
      <dl className="grid grid-cols-2 gap-3" data-testid="deporte">
        <Dato nombre="Corriendo" valor={`${num(t.km)} km`} detalle={`${t.carreras} ${t.carreras === 1 ? 'carrera' : 'carreras'}`} />
        <Dato nombre="Fuerza" valor={`${t.fuerza} ${t.fuerza === 1 ? 'sesión' : 'sesiones'}`} detalle={`${t.minutos} min`} />
        {t.boxeo > 0 && <Dato nombre="Boxeo" valor={`${t.boxeo} ${t.boxeo === 1 ? 'sesión' : 'sesiones'}`} detalle={`${t.minutosBoxeo} min`} />}
      </dl>
      <p className="mt-3 text-sm text-muted-foreground">{t.apps.length ? `Lo recibo de ${t.apps.join(', ').replace(/, ([^,]*)$/, ' y $1')}. El resto sale de la semana que pusiste.` : 'Sale de la semana que pusiste. Con Dominada, Zancada, Box-E o Garmin tendré lo que haces de verdad.'}</p>
      <Enlace href="/entrenos">Ver mis entrenos</Enlace>
    </Tarjeta>
  );
}

function Comida({ hoy }: { hoy: DayKey }) {
  const { plan } = usePlan();
  const dias = useMemo(() => Array.from({ length: 7 }, (_, i) => addDays(hoy, -i - 1)), [hoy]);
  const objetivos = useObjetivos(dias);
  const { data } = useRange(dias[6], dias[0]);
  if (!plan || !objetivos || !data) return null;
  const faltan = sinCerrar(data, plan.cerrados);
  const conComida = dias.filter((d) => data.some((e) => e.day === d));
  const completos = conComida.filter((d) => !faltan.has(d)).map((d) => {
    const suyas = data.filter((e) => e.day === d);
    const o = objetivos.get(d)!;
    const suma = (k: 'calories' | 'protein') => suyas.reduce((s, e) => s + e.item[k], 0);
    return { kcal: Math.abs(suma('calories') / o.kcal - 1) <= 0.1, proteina: suma('protein') >= o.proteina * 0.9 };
  });
  const n = completos.length;
  return (
    <Tarjeta titulo="Comida, últimos 7 días">
      {n > 0 ? (
        <dl className="grid grid-cols-2 gap-3" data-testid="comida">
          <Dato nombre="Llegas a la proteína" valor={`${completos.filter((d) => d.proteina).length} de ${n} días`} />
          <Dato nombre="Cerca de tu energía" valor={`${completos.filter((d) => d.kcal).length} de ${n} días`} />
        </dl>
      ) : <p className="text-sm">{conComida.length ? 'Me falta saber si comiste algo fuera del menú. Dímelo en Consulta.' : 'Aún no sé qué has comido. Sigue el menú en Táper y me llegará solo, o añádelo aquí.'}</p>}
      <Button asChild variant="outline" className="mt-3 h-11 w-full"><Link href="/diary" onClick={() => setSelectedDay(todayKey())}><Plus /> Añadir algo fuera del menú</Link></Button>
      <Enlace href="/stats">Ver mi comida al detalle</Enlace>
    </Tarjeta>
  );
}

/** Lo que Táper cuenta de tus compras. Solo sale si hay alguna. */
function Compra() {
  const { recibido } = useTaper();
  const [ultima, ...antes] = recibido?.datos.compras ?? [];
  if (!ultima) return null;
  const fecha = (d: DayKey) => dayNoon(d).toLocaleDateString('es-ES', { day: 'numeric', month: 'long' });
  const productos = (n: number) => `${n} ${n === 1 ? 'producto' : 'productos'}`;
  return (
    <Tarjeta titulo="Lo que has comprado">
      <p data-testid="compra"><span className="font-semibold">{fecha(ultima.fecha)}</span>: {productos(ultima.productos.length)}{ultima.coste_eur !== null && `, ${formatPrice(ultima.coste_eur, 'EUR')}`}</p>
      {ultima.productos.length > 0 && (
        <details className="mt-2 text-sm"><summary className="cursor-pointer font-medium text-primary">Ver los productos</summary><p className="mt-2 text-muted-foreground">{ultima.productos.join(', ')}</p></details>
      )}
      {antes.length > 0 && <p className="mt-2 text-sm text-muted-foreground">Antes: {antes.slice(0, 3).map((c) => `${fecha(c.fecha)}${c.coste_eur !== null ? ` (${formatPrice(c.coste_eur, 'EUR')})` : ''}`).join(', ')}.</p>}
      <p className="mt-2 text-sm text-muted-foreground">Me llega de Táper. Es la compra de toda la casa.</p>
    </Tarjeta>
  );
}

function Dato({ nombre, valor, detalle }: { nombre: string; valor: string; detalle?: string }) {
  return (
    <div>
      <dt className="text-sm text-muted-foreground">{nombre}</dt>
      <dd className="text-xl font-semibold tabular-nums">{valor}</dd>
      {detalle && <dd className="text-sm tabular-nums text-muted-foreground">{detalle}</dd>}
    </div>
  );
}

function Enlace({ href, children }: { href: string; children: string }) {
  return <Link href={href} className="mt-1 flex min-h-11 items-center justify-between text-sm font-medium text-primary">{children}<ChevronRight className="h-4 w-4" aria-hidden="true" /></Link>;
}
