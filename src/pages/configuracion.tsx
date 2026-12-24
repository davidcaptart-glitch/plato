import { useEffect, useRef, useState } from 'react';
import { Link } from 'wouter';
import { Button } from '@/components/ui/button';
import { borradorDe, CamposCocina, CamposCuerpo, perfilDe, type Errores } from '@/components/plan/perfil';
import { ObjetivoEditor } from '@/components/plan/ObjetivoEditor';
import { SemanaEditor } from '@/components/plan/SemanaEditor';
import { addWeight } from '@/data/weight';
import { guardarPlan } from '@/hooks/plan';
import { useUid } from '@/lib/auth';
import { todayKey } from '@/lib/dates';
import { reportError } from '@/lib/notify';
import { erroresPerfil } from '@/plan/calculo';
import type { Perfil, Plan } from '@/plan/tipos';

const PASOS: Array<{ titulo: string; texto: string; campos: (keyof Perfil)[] }> = [
  { titulo: 'Sobre ti', texto: 'Con esto calculo lo que gasta tu cuerpo. Los datos se quedan en este móvil.', campos: ['sexo', 'nacimiento', 'alturaCm', 'pesoKg'] },
  { titulo: 'Tu objetivo', texto: 'Puedes juntar varias metas y cambiarlas cuando quieras.', campos: ['objetivo', 'pesoObjetivoKg', 'fechaMeta'] },
  { titulo: 'Tu semana de entreno', texto: 'Toca cada día que entrenes. Es tu semana normal: luego puedes cambiar días sueltos.', campos: [] },
  { titulo: 'Dinero y cocina', texto: 'Con esto le pido tu menú a Táper.', campos: ['presupuestoSemana', 'minutosCocina'] },
];

/** Configuración inicial en cuatro pasos. */
export default function ConfiguracionPage({ plan }: { plan: Plan }) {
  const uid = useUid();
  const [paso, setPaso] = useState(0);
  const [b, setB] = useState(() => borradorDe());
  const [semana, setSemana] = useState(plan.semana);
  const [errores, setErrores] = useState<Errores>({});
  const [guardando, setGuardando] = useState(false);
  const titulo = useRef<HTMLHeadingElement>(null);
  const primera = useRef(true);
  useEffect(() => {
    if (primera.current) primera.current = false;
    else titulo.current?.focus();
  }, [paso]);

  const { titulo: nombre, texto, campos } = PASOS[paso];
  const set = (c: Partial<typeof b>) => setB((x) => ({ ...x, ...c }));

  const seguir = async () => {
    const perfil = perfilDe(b);
    const todos: Errores = { ...erroresPerfil(perfil, todayKey()), ...(perfil.objetivo ? {} : { objetivo: 'Elige al menos una meta.' }) };
    const aqui = Object.fromEntries(Object.entries(todos).filter(([k]) => campos.includes(k as keyof Perfil))) as Errores;
    setErrores(aqui);
    if (Object.keys(aqui).length) return;
    if (paso < PASOS.length - 1) return setPaso(paso + 1);
    setGuardando(true);
    try {
      await addWeight(uid, perfil.pesoKg!, new Date());
      // Pide al navegador que no borre los datos si falta espacio. Si dice que no, todo sigue igual.
      void navigator.storage?.persist?.().catch(() => undefined);
      await guardarPlan({ ...plan, perfil: { ...(perfil as Perfil), metaDesde: todayKey() }, semana, desde: todayKey() });
    } catch (e) {
      reportError(e, 'No se ha podido guardar');
      setGuardando(false);
    }
  };

  return (
    <main className="mx-auto flex min-h-dvh max-w-xl flex-col px-4 pb-6 pt-[calc(env(safe-area-inset-top)+20px)]">
      <p className="text-lg font-bold tracking-tight text-primary">Plato</p>
      {paso === 0 && <p className="mt-1 text-muted-foreground">Tu nutricionista: cuida tu objetivo con lo que comes y lo que entrenas.</p>}
      <p className="mt-5 text-sm text-muted-foreground">Paso {paso + 1} de {PASOS.length}</p>
      <h1 ref={titulo} tabIndex={-1} className="text-3xl font-bold tracking-tight outline-none">{nombre}</h1>
      <p className="mb-5 mt-1 text-muted-foreground">{texto}</p>

      <div className="flex-1">
        {paso === 0 && <CamposCuerpo b={b} set={set} e={errores} />}
        {paso === 1 && <ObjetivoEditor b={b} set={set} e={errores} />}
        {paso === 2 && <SemanaEditor semana={semana} onCambio={setSemana} />}
        {paso === 3 && <CamposCocina b={b} set={set} e={errores} />}
      </div>

      <div className="mt-6 flex gap-2">
        {paso > 0 && <Button variant="outline" className="h-12 px-6 text-base" onClick={() => setPaso(paso - 1)}>Atrás</Button>}
        <Button className="h-12 flex-1 text-base" disabled={guardando} onClick={() => void seguir()}>
          {paso === PASOS.length - 1 ? 'Empezar la consulta' : 'Seguir'}
        </Button>
      </div>
      {paso === 0 && (
        <>
          <Link href="/import" className="mt-4 self-center p-2 text-sm font-medium text-primary underline underline-offset-4">Ya tengo una copia de seguridad</Link>
          <p className="mt-3 text-center text-sm text-muted-foreground">Plato da orientación general para adultos sanos. No sustituye a un médico ni a un dietista.</p>
        </>
      )}
    </main>
  );
}
