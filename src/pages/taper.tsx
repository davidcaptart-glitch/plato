import { useRef, useState } from 'react';
import { Link } from 'wouter';
import { AlertTriangle, ArrowLeft, Check, ChevronDown, ExternalLink } from 'lucide-react';
import { toast } from 'sonner';
import { Tarjeta } from '@/components/plan/campos';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { enviarOrden, guardarMenu, useTaper } from '@/hooks/suite';
import { formatPrice } from '@/lib/currency';
import { dayNoon, relativeDayLabel, type DayKey } from '@/lib/dates';
import { reportError } from '@/lib/notify';
import { cn } from '@/lib/utils';
import { leerMenu, renegociar, RONDAS_MAX, type Cumplimiento, type DiaCumple, type Menu, type Momento, type Orden } from '@/suite/taper';

const NOMBRE: Record<Momento, string> = { desayuno: 'Desayuno', almuerzo: 'Almuerzo', comida: 'Comida', merienda: 'Merienda', cena: 'Cena' };
const euros = (n: number) => formatPrice(n, 'EUR');
const nombreDia = (d: DayKey, hoy: DayKey) => {
  const s = relativeDayLabel(d, hoy) ?? dayNoon(d).toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric' });
  return s.charAt(0).toUpperCase() + s.slice(1);
};
const corta = (d: DayKey) => dayNoon(d).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' });
const plural = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`;

export default function TaperPage() {
  const { hoy, estado, nueva, error } = useTaper();
  const [ocupado, setOcupado] = useState(false);
  if (error) return <p role="alert" className="p-4">No se ha podido abrir el buzón que comparten Plato y Táper. Cierra las dos apps y vuelve a abrirlas.</p>;
  if (!estado) return <Skeleton className="h-72 rounded-2xl bg-white/80" />;
  const { orden, menu, cumple, caducada, alDia, ahora } = estado;

  const enviar = async (o: Orden | null, aviso: string) => {
    if (!o || ocupado) return;
    setOcupado(true);
    try {
      await enviarOrden(o);
      toast.success(aviso);
    } catch (e) {
      reportError(e, 'No se ha podido enviar la orden');
    } finally {
      setOcupado(false);
    }
  };
  const vigente = orden && !caducada ? orden : null;

  return (
    <div className="space-y-4">
      <header>
        <Link href="/plan" className="-ml-1 mb-1 inline-flex min-h-11 items-center gap-1 text-sm font-medium text-primary"><ArrowLeft className="h-4 w-4" /> Mi plan</Link>
        <h1 className="text-2xl font-bold tracking-tight">Orden a Táper</h1>
        <p className="text-muted-foreground">Yo digo qué necesitas. Los platos, las recetas y la compra se ven en Táper.</p>
      </header>

      {!vigente && (
        <Tarjeta titulo={caducada ? 'Tu última orden ha terminado' : 'Lo que necesitas estos días'}>
          <Resumen orden={ahora} />
          <Button className="mt-4 h-12 w-full text-base" disabled={ocupado} onClick={() => void enviar(nueva(), 'Orden enviada. Ábrela en Táper')}>Enviar orden a Táper</Button>
          <p className="mt-3 text-sm text-muted-foreground">Van las calorías, los macros, el presupuesto, los días de táper y lo que no comes. Tu peso y tus datos de salud no salen de Plato.</p>
        </Tarjeta>
      )}

      {vigente && !alDia && (
        <section className="rounded-2xl border-2 border-primary bg-white p-4 shadow-sm">
          <h2 className="text-lg font-semibold">La orden se ha quedado antigua</h2>
          <p className="mt-1 text-sm">Han cambiado tus objetivos o quedan pocos días. Envía otra para que el menú siga encajando.</p>
          <Button className="mt-3 h-11 w-full" disabled={ocupado} onClick={() => void enviar(nueva(), 'Orden actualizada. Ábrela en Táper')}>Actualizar orden</Button>
        </section>
      )}

      {vigente && !menu && (
        <Tarjeta titulo="Falta la respuesta de Táper">
          <p className="text-sm">Abre Táper, toca «Ver qué cambia» en Hoy y acepta. Al volver aquí verás si el menú cumple.</p>
          <AbrirTaper />
        </Tarjeta>
      )}

      {vigente && cumple && (
        <>
          <Veredicto orden={vigente} c={cumple} ocupado={ocupado} onRenegociar={(o) => void enviar(o, 'Orden más barata enviada. Ábrela en Táper')} />
          <Dias c={cumple} hoy={hoy} />
        </>
      )}

      <PorArchivo orden={vigente} />
    </div>
  );
}

function AbrirTaper({ className }: { className?: string }) {
  return (
    <Button asChild variant="outline" className={cn('mt-3 h-11 w-full', className)}>
      <a href="../taper/" target="_blank" rel="noreferrer"><ExternalLink /> Abrir Táper</a>
    </Button>
  );
}

function Resumen({ orden }: { orden: Orden }) {
  const { dias, presupuesto, excluidos, cocina, tapers_fuera } = orden.datos;
  const kcal = dias.map((d) => d.kcal);
  const filas: Array<[string, string]> = [
    ['Días', `del ${corta(orden.desde)} al ${corta(orden.hasta)}`],
    ['Energía', Math.min(...kcal) === Math.max(...kcal) ? `${kcal[0]} kcal al día` : `${Math.min(...kcal)}–${Math.max(...kcal)} kcal al día`],
    ['Proteína', `${dias[0].proteina_g} g al día, mínimo ${dias[0].comidas[0].proteina_min_g} g en comida y cena`],
    ['Presupuesto', presupuesto.semana_eur === null ? 'Sin límite' : `${euros(presupuesto.semana_eur)} a la semana`],
    ['Cocina', `${cocina.minutos_dia} min al día`],
    ['Táper fuera', tapers_fuera.length ? plural(tapers_fuera.length, 'día', 'días') : 'Ningún día'],
    ...(excluidos.length ? [['Sin', excluidos.join(', ')] as [string, string]] : []),
  ];
  return (
    <dl className="space-y-1.5 text-sm">
      {filas.map(([k, v]) => (
        <div key={k} className="flex justify-between gap-4"><dt className="text-muted-foreground">{k}</dt><dd className="text-right font-medium">{v}</dd></div>
      ))}
    </dl>
  );
}

function Punto({ bien, children }: { bien: boolean; children: React.ReactNode }) {
  const Icono = bien ? Check : AlertTriangle;
  return (
    <li className="flex gap-2.5">
      <Icono aria-label={bien ? 'Cumple' : 'No cumple'} className={cn('mt-0.5 h-5 w-5 flex-none', bien ? 'text-primary' : 'text-amber-600')} />
      <span>{children}</span>
    </li>
  );
}

function Veredicto({ orden, c, ocupado, onRenegociar }: { orden: Orden; c: Cumplimiento; ocupado: boolean; onRenegociar: (o: Orden) => void }) {
  const cortoProte = c.dias.filter((d) => d.platos.length && d.proteina === 'corto').length;
  const energia = c.dias.filter((d) => d.platos.length && d.kcal !== 'bien').length;
  const otra = renegociar(orden, c, new Date().toISOString());
  if (!c.conMenu) {
    return (
      <Tarjeta titulo="El menú está vacío">
        <p className="text-sm">Táper no tiene comidas ni cenas puestas en estos días. Revisa allí tu semana normal.</p>
        <AbrirTaper />
      </Tarjeta>
    );
  }
  return (
    <Tarjeta titulo={c.cumplen === c.conMenu && !c.pasado ? 'El menú cumple' : `Cumple ${c.cumplen} de ${plural(c.conMenu, 'día', 'días')}`}>
      <ul className="space-y-2 text-sm" data-testid="veredicto">
        <Punto bien={!c.proteinaRota && !cortoProte}>
          {c.proteinaRota
            ? `${plural(c.proteinaRota, 'comida no llega', 'comidas no llegan')} a tu proteína mínima. Cámbiala en Táper o súmale huevo, atún o yogur.`
            : cortoProte
              ? `Todas las comidas llegan al mínimo de proteína, pero ${plural(cortoProte, 'día va justo', 'días van justos')}: compénsalo en el desayuno o la merienda.`
              : 'Proteína suficiente todos los días.'}
        </Punto>
        <Punto bien={!energia}>{energia ? `${plural(energia, 'día se aleja', 'días se alejan')} más de un 15 % de la energía que toca en esas comidas.` : 'Energía ajustada a cada día.'}</Punto>
        <Punto bien={!c.pasado}>
          {euros(c.costeSemana)} a la semana
          {c.costeMaxSemana === null ? ', sin límite de presupuesto.' : c.pasado
            ? `: ${euros(c.costeSemana - c.costeMaxSemana)} más de los ${euros(c.costeMaxSemana)} que tocan a estas comidas.`
            : `, dentro de los ${euros(c.costeMaxSemana)} que tocan a estas comidas.`}
        </Punto>
        {orden.datos.excluidos.length > 0 && <Punto bien={!c.excluidos.length}>{c.excluidos.length ? `Hay platos con algo que no comes: ${c.excluidos.join(', ')}.` : 'Nada de lo que no comes.'}</Punto>}
      </ul>
      {c.pasado && (otra ? (
        <div className="mt-4 rounded-xl bg-gray-50 p-3 text-sm">
          <p>Puedo pedir un menú más barato: menos grasa e hidratos en los platos (los completas con avena, pan o arroz) y más huevo, legumbre, atún y pollo. Tu proteína y las calorías del día no cambian.</p>
          <Button className="mt-3 h-11 w-full" disabled={ocupado} onClick={() => onRenegociar(otra)}>Pedir un menú más barato</Button>
        </div>
      ) : orden.datos.ronda >= RONDAS_MAX && (
        <p className="mt-4 rounded-xl bg-gray-50 p-3 text-sm">
          Ya he pedido el menú más barato {RONDAS_MAX - 1} veces y no baja más sin quitarte proteína. Este menú cuesta unos {euros(c.costeSemana)} a la semana: sube el presupuesto en <Link href="/ajustes" className="font-medium text-primary underline underline-offset-4">Ajustes</Link> o cambia platos en Táper.
        </p>
      ))}
      <AbrirTaper />
      <p className="mt-3 text-sm text-muted-foreground">El coste es el de tu ración con los precios de Táper. En la caja pagas envases enteros.</p>
    </Tarjeta>
  );
}

const PRIMEROS = 7;
function Dias({ c, hoy }: { c: Cumplimiento; hoy: DayKey }) {
  const [todos, setTodos] = useState(false);
  const dias = c.dias.filter((d) => d.fecha >= hoy);
  return (
    <section className="space-y-2">
      <h2 className="text-lg font-semibold">Día a día</h2>
      {(todos ? dias : dias.slice(0, PRIMEROS)).map((d) => <Dia key={d.fecha} d={d} hoy={hoy} />)}
      {!todos && dias.length > PRIMEROS && <Button variant="outline" className="h-11 w-full" onClick={() => setTodos(true)}>Ver los {dias.length} días</Button>}
    </section>
  );
}

function Dia({ d, hoy }: { d: DiaCumple; hoy: DayKey }) {
  const n = d.platos.length;
  const pega = !n ? null
    : d.excluidos.length ? `Lleva ${d.excluidos.join(', ')}`
      : d.bajoMinimo.length ? 'No llega a la proteína mínima'
        : d.kcal !== 'bien' ? (d.kcal === 'alto' ? 'Energía de más' : 'Energía de menos')
          : d.proteina === 'corto' ? 'Proteína justa' : null;
  return (
    <details className="group rounded-2xl bg-white shadow-sm" open={d.fecha === hoy}>
      <summary className="flex min-h-14 cursor-pointer list-none items-center gap-3 px-4 py-2.5 [&::-webkit-details-marker]:hidden">
        <span className="min-w-0 flex-1">
          <span className="block font-medium">{nombreDia(d.fecha, hoy)}</span>
          <span className={cn('block text-sm', pega ? 'text-amber-700' : 'text-muted-foreground')}>{pega ?? (n ? 'Cumple' : 'Sin platos en Táper')}</span>
        </span>
        {n > 0 && <span className="flex-none text-right text-sm tabular-nums">{d.menu.kcal} kcal<span className="block text-muted-foreground">{euros(d.menu.coste)}</span></span>}
        <ChevronDown aria-hidden="true" className="h-5 w-5 flex-none text-gray-400 transition-transform group-open:rotate-180" />
      </summary>
      <div className="border-t border-gray-100 px-4 py-3 text-sm">
        {d.bajoMinimo.length > 0 && <p className="py-1.5">{d.bajoMinimo.map((p) => NOMBRE[p.momento]).join(' y ')}: por debajo de tu proteína mínima. Cambia el plato en Táper.</p>}
        {d.sinPlato.length > 0 && <p className="py-1.5 text-muted-foreground">{d.sinPlato.map((m) => NOMBRE[m]).join(' y ')}: sin plato en Táper.</p>}
        {n > 0 && (
          <>
            <table className="mt-2 w-full tabular-nums">
              <thead><tr className="text-left text-muted-foreground"><th className="py-1 font-normal">En estas comidas</th><th className="text-right font-normal">Menú</th><th className="text-right font-normal">Toca</th></tr></thead>
              <tbody>
                {([['Energía', d.menu.kcal, d.toca.kcal, 'kcal', d.kcal], ['Proteína', d.menu.proteina, d.toca.proteina, 'g', d.proteina], ['Hidratos', d.menu.hidratos, d.toca.hidratos, 'g', d.hidratos], ['Grasa', d.menu.grasa, d.toca.grasa, 'g', 'bien']] as const).map(([k, hay, toca, u, e]) => (
                  <tr key={k}>
                    <th className="py-0.5 text-left font-normal">{k}</th>
                    <td className={cn('text-right font-medium', e !== 'bien' && 'text-amber-700')}>{hay} {u}</td>
                    <td className="text-right text-muted-foreground">{toca} {u}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="mt-2 text-muted-foreground">
              {d.resto.kcal > 0 ? `Para el resto del día te quedan ${d.resto.kcal} kcal y ${d.resto.proteina} g de proteína.` : 'Con estas comidas ya cubres la energía del día.'}
            </p>
          </>
        )}
      </div>
    </details>
  );
}

/** Para cuando las dos apps no comparten datos: otro móvil, o iPhone con las apps instaladas. */
function PorArchivo({ orden }: { orden: Orden | null }) {
  const input = useRef<HTMLInputElement>(null);
  const abrir = async (f: File | undefined) => {
    if (!f) return;
    let menu: Menu | null = null;
    try { menu = leerMenu(JSON.parse(await f.text())); } catch { /* no es JSON */ }
    if (!menu) return void toast.error('El archivo no es un menú de Táper');
    if (!orden || menu.datos.orden !== orden.generado) return void toast.error('Ese menú responde a otra orden. Abre en Táper la última que enviaste');
    try {
      await guardarMenu(menu);
      toast.success('Menú recibido');
    } catch (e) {
      reportError(e, 'No se ha podido guardar el menú');
    }
  };
  const guardar = async () => {
    const archivo = new File([JSON.stringify(orden, null, 1)], `plato-orden-${orden!.desde}.json`, { type: 'application/json' });
    if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [archivo] })) {
      try { return await navigator.share({ files: [archivo] }); } catch (e) { if ((e as Error).name === 'AbortError') return; }
    }
    const url = URL.createObjectURL(archivo);
    Object.assign(document.createElement('a'), { href: url, download: archivo.name }).click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  if (!orden) return null;
  return (
    <details className="rounded-2xl bg-white p-4 shadow-sm">
      <summary className="cursor-pointer font-semibold">¿La orden no aparece en Táper?</summary>
      <p className="mt-2 text-sm text-muted-foreground">Pasa si Táper está en otro móvil, o en iPhone con las apps instaladas: cada una guarda sus datos aparte. Envía la orden como archivo y ábrela en Táper, en Perfil › Plato. Allí mismo guardas el menú para traerlo aquí.</p>
      <input ref={input} type="file" accept=".json,application/json" className="hidden" aria-label="Menú de Táper" onChange={(e) => { void abrir(e.target.files?.[0]); e.target.value = ''; }} />
      <div className="mt-3 flex flex-wrap gap-2">
        <Button variant="outline" className="h-11" onClick={() => void guardar()}>Enviar orden como archivo</Button>
        <Button variant="outline" className="h-11" onClick={() => input.current?.click()}>Abrir menú de Táper</Button>
      </div>
    </details>
  );
}
