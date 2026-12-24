import { useState } from 'react';
import { Link } from 'wouter';
import { ArrowLeft, Download, Upload } from 'lucide-react';
import { toast } from 'sonner';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { Skeleton } from '@/components/ui/skeleton';
import { Button } from '@/components/ui/button';
import { aNumero, aTexto, Campo, Tarjeta } from '@/components/plan/campos';
import { borradorDe, CamposCocina, CamposCuerpo, perfilDe, type Borrador, type Errores } from '@/components/plan/perfil';
import { SemanaEditor } from '@/components/plan/SemanaEditor';
import { guardarPlan, usePlan } from '@/hooks/plan';
import { get } from '@/lib/api';
import { todayKey } from '@/lib/dates';
import { invalidate, resetLive } from '@/lib/liveStore';
import { borrarTodo } from '@/lib/localApi';
import { background, reportError } from '@/lib/notify';
import { erroresPerfil, LIMITES, REGULACION } from '@/plan/calculo';
import { metasDe, tituloMetas } from '@/plan/metas';
import type { Perfil, Plan, Regulacion } from '@/plan/tipos';

const REGULABLES: Array<[keyof Regulacion, string, string]> = [
  ['proteina', 'Proteína', 'g/kg'],
  ['superavit', 'Extra para ganar músculo', '%'],
  ['deficit', 'Recorte para perder grasa', '%'],
  ['hidratosDescanso', 'Hidratos sin running', 'g/kg'],
  ['hidratosSuave', 'Hidratos en día suave', 'g/kg'],
  ['hidratosDuro', 'Hidratos en día duro o largo', 'g/kg'],
  ['factorVida', 'Actividad diaria sin deporte', '×'],
  ['kcalKmKg', 'Gasto al correr', 'kcal/km/kg'],
  ['kcalMinFuerza', 'Gasto en fuerza', 'kcal/min'],
  ['minimoKcal', 'Tu mínimo de calorías', 'kcal'],
];

export default function AjustesPage() {
  const { plan } = usePlan();
  if (!plan?.perfil) return <Skeleton className="h-72 rounded-2xl bg-white/80" />;
  return <Ajustes plan={plan} perfil={plan.perfil} />;
}

function Ajustes({ plan, perfil }: { plan: Plan; perfil: Perfil }) {
  const [b, setB] = useState(() => borradorDe(perfil));
  const [errores, setErrores] = useState<Errores>({});
  const [sucio, setSucio] = useState(false);
  const [borrando, setBorrando] = useState(false);
  const set = (c: Partial<Borrador>) => {
    setB((x) => ({ ...x, ...c }));
    setSucio(true);
  };

  const guardar = () => {
    const nuevo = { ...perfilDe(b, perfil), pesoKg: perfil.pesoKg };
    const e = erroresPerfil(nuevo, todayKey());
    setErrores(e);
    if (Object.keys(e).length) return toast.error('Revisa los campos marcados');
    background(guardarPlan({ ...plan, perfil: nuevo as Perfil }));
    setSucio(false);
    toast.success('Guardado');
  };

  return (
    <div className="space-y-4">
      <Link href="/" className="-ml-1 inline-flex min-h-11 items-center gap-1 text-sm font-medium text-primary"><ArrowLeft className="h-4 w-4" aria-hidden="true" /> Consulta</Link>
      <h1 className="text-2xl font-bold tracking-tight">Ajustes</h1>
      <Tarjeta titulo="Objetivo">
        <p>{tituloMetas(metasDe(perfil))}</p>
        <Button variant="outline" asChild className="mt-3 h-11 w-full"><Link href="/objetivo">Ver o cambiar mi objetivo</Link></Button>
      </Tarjeta>
      <Tarjeta titulo="Sobre ti">
        <CamposCuerpo b={b} set={set} e={errores} sinPeso />
        <p className="mt-3 text-sm text-muted-foreground">El peso se anota en <Link href="/datos" className="font-medium text-primary underline underline-offset-4">Mis datos</Link>.</p>
      </Tarjeta>
      <Tarjeta titulo="Dinero y cocina"><CamposCocina b={b} set={set} e={errores} /></Tarjeta>
      {sucio && (
        <div className="sticky bottom-3 z-10">
          <Button className="h-12 w-full text-base shadow-lg" onClick={guardar}>Guardar cambios</Button>
        </div>
      )}

      <section>
        <h2 className="mb-2 text-lg font-semibold">Semana tipo</h2>
        <SemanaEditor semana={plan.semana} onCambio={(semana) => background(guardarPlan({ ...plan, semana }))} />
        <Button variant="outline" asChild className="mt-3 h-11 w-full bg-white"><Link href="/entrenos">Traer entrenos de Garmin y otras apps</Link></Button>
      </section>

      <Calculo plan={plan} perfil={perfil} />

      <Tarjeta titulo="Copia de seguridad">
        <p className="mb-3 text-sm text-muted-foreground">Tus datos solo están en este móvil. Guarda una copia de vez en cuando: si borras los datos del navegador, se pierden.</p>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => void guardarCopia()}><Download /> Guardar copia</Button>
          <Button variant="outline" asChild><Link href="/import"><Upload /> Recuperar copia</Link></Button>
        </div>
      </Tarjeta>

      <Tarjeta titulo="Tu salud">
        <p className="text-sm">
          Plato da orientación general para adultos sanos. No sustituye a un médico ni a un dietista. Si tienes una patología, estás en embarazo o te preocupa tu relación con la comida, consulta antes con un profesional.
        </p>
      </Tarjeta>

      <Tarjeta titulo="Acerca de Plato">
        <p className="text-sm text-muted-foreground">
          Versión {__APP_VERSION__}. Datos de productos: <a className="underline" href="https://es.openfoodfacts.org" target="_blank" rel="noreferrer">Open Food Facts</a> (licencia ODbL) y <a className="underline" href="https://fdc.nal.usda.gov" target="_blank" rel="noreferrer">USDA FoodData Central</a> para los genéricos. Al buscar o escanear un producto nuevo, se envía a Open Food Facts solo ese texto o código. Basado en Nutrito y openCalory, ambos con <a className="underline" href="./licencias.txt" target="_blank" rel="noreferrer">licencia MIT</a>.
        </p>
        <Button variant="ghost" className="-ml-4 mt-2 text-destructive" onClick={() => setBorrando(true)}>Borrar todos mis datos</Button>
      </Tarjeta>

      <ConfirmDialog
        open={borrando}
        title="¿Borrar todos tus datos?"
        description="Se eliminan de este móvil el perfil, el diario, los alimentos, los platos y los pesajes. No se puede deshacer."
        onConfirm={() => {
          borrarTodo().then(() => { resetLive(); invalidate(() => true); }, (e) => reportError(e, 'No se han podido borrar los datos'));
        }}
        onClose={() => setBorrando(false)}
      />
    </div>
  );
}

function Calculo({ plan, perfil }: { plan: Plan; perfil: Perfil }) {
  const [v, setV] = useState(() => textos(perfil.regulacion));
  const [e, setE] = useState<Partial<Record<keyof Regulacion, string>>>({});
  const guardar = (r: Regulacion) => {
    background(guardarPlan({ ...plan, perfil: { ...perfil, regulacion: r }, desde: todayKey() }));
    setV(textos(r));
    setE({});
    toast.success('Cálculo actualizado');
  };
  const validar = () => {
    const err: typeof e = {};
    const r = { ...perfil.regulacion };
    for (const [k] of REGULABLES) {
      const n = aNumero(v[k]);
      const [min, max] = LIMITES[k];
      if (n === undefined || n < min || n > max) err[k] = `Entre ${aTexto(min)} y ${aTexto(max)}`;
      else r[k] = n;
    }
    setE(err);
    if (!Object.keys(err).length) guardar(r);
  };
  return (
    <details className="rounded-2xl bg-white p-4 shadow-sm">
      <summary className="cursor-pointer text-lg font-semibold">Regular el cálculo</summary>
      <p className="mb-4 mt-2 text-sm text-muted-foreground">Los valores de partida sirven para la mayoría. Plato nunca baja de tu gasto en reposo, pongas lo que pongas aquí.</p>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {REGULABLES.map(([k, nombre, unidad]) => (
          <Campo key={k} etiqueta={nombre} unidad={unidad} valor={v[k]} error={e[k]} onCambio={(t) => setV((x) => ({ ...x, [k]: t }))} />
        ))}
      </div>
      <div className="mt-4 flex flex-wrap gap-2">
        <Button onClick={validar}>Aplicar</Button>
        <Button variant="ghost" onClick={() => guardar({ ...REGULACION })}>Volver a los valores de partida</Button>
      </div>
    </details>
  );
}

const textos = (r: Regulacion) => Object.fromEntries(Object.entries(r).map(([k, n]) => [k, aTexto(n)])) as Record<keyof Regulacion, string>;

async function guardarCopia() {
  try {
    const data = await get('/export');
    const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
    Object.assign(document.createElement('a'), { href: url, download: `plato-copia-${todayKey()}.json` }).click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  } catch (e) {
    reportError(e, 'No se ha podido guardar la copia');
  }
}
