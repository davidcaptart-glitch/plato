import { useState } from 'react';
import { Link } from 'wouter';
import { ArrowLeft, Check, SendHorizontal } from 'lucide-react';
import { Describir } from '@/components/food/Describir';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { entender, nombreDia } from '@/asistente/entender';
import { EJEMPLOS, NO_ENTIENDO, reconoce, responder, type Datos, type Propuesta, type Respuesta } from '@/asistente/responder';
import { MEAL_LABELS } from '@/data/types';
import { useAplicar, useDatosAsistente } from '@/hooks/asistente';
import { useDiaryActions } from '@/hooks/useDiaryActions';

interface Turno {
  id: number;
  pregunta: string;
  respuesta: Respuesta;
  /** Propuestas ya aceptadas, por posición; -1 es el borrador de comida. */
  hechas: number[];
}

// Vive en memoria mientras la app está abierta. No se guarda ni sale del móvil.
let conversacion: Turno[] = [];

export default function PreguntarPage() {
  const datos = useDatosAsistente();
  const [turnos, setTurnos] = useState(conversacion);
  const [texto, setTexto] = useState('');
  const guardar = (f: (t: Turno[]) => Turno[]) => setTurnos((conversacion = f(conversacion)));

  const preguntar = (frase: string) => {
    const pregunta = frase.trim();
    if (!pregunta || !datos) return;
    const d: Datos = { ...datos, ahora: new Date() };
    const q = entender(pregunta, d.hoy, reconoce(d.foods));
    guardar((t) => [{ id: (t[0]?.id ?? 0) + 1, pregunta, respuesta: q ? responder(q, d) : NO_ENTIENDO, hechas: [] }, ...t].slice(0, 30));
    setTexto('');
  };

  return (
    <div className="space-y-4">
      <header>
        <Link href="/" className="-ml-1 mb-1 inline-flex min-h-11 items-center gap-1 text-sm font-medium text-primary"><ArrowLeft className="h-4 w-4" /> Consulta</Link>
        <h1 className="text-2xl font-bold tracking-tight">Pregunta a Plato</h1>
        <p className="text-muted-foreground">Responde con tus datos, sin conexión. No cambia nada sin que lo aceptes.</p>
      </header>

      {!datos ? <Skeleton className="h-40 rounded-2xl bg-white/80" /> : (
        <>
          <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); preguntar(texto); }}>
            <Input
              aria-label="Tu pregunta"
              value={texto}
              onChange={(e) => setTexto(e.target.value)}
              placeholder="¿Cuánta proteína me falta?"
              enterKeyHint="send"
              autoComplete="off"
              maxLength={300}
              className="h-12 text-base"
            />
            <Button type="submit" size="icon" aria-label="Preguntar" disabled={!texto.trim()} className="h-12 w-12 flex-none"><SendHorizontal /></Button>
          </form>

          {!turnos.length && <Ejemplos lista={EJEMPLOS} onElegir={preguntar} />}

          <div aria-live="polite" className="space-y-4">
            {turnos.map((t) => (
              <Conversado
                key={t.id}
                turno={t}
                datos={datos}
                onElegir={preguntar}
                onHecha={(i) => guardar((ts) => ts.map((x) => (x.id === t.id ? { ...x, hechas: [...x.hechas, i] } : x)))}
              />
            ))}
          </div>
        </>
      )}
    </div>
  );
}

function Ejemplos({ lista, onElegir }: { lista: string[]; onElegir: (s: string) => void }) {
  return (
    <div className="flex flex-wrap gap-2">
      {lista.map((s) => <Button key={s} type="button" variant="outline" className="h-auto min-h-11 whitespace-normal rounded-full px-4 py-2 text-left font-normal" onClick={() => onElegir(s)}>{s}</Button>)}
    </div>
  );
}

function Conversado({ turno: { pregunta, respuesta: r, hechas }, datos, onElegir, onHecha }: {
  turno: Turno; datos: Omit<Datos, 'ahora'>; onElegir: (s: string) => void; onHecha: (i: number) => void;
}) {
  const aplicar = useAplicar();
  const { addFoods } = useDiaryActions();
  return (
    <article className="space-y-3 rounded-2xl bg-white p-4 shadow-sm">
      <h2 className="break-words font-semibold">{pregunta}</h2>
      {r.texto.map((l) => <p key={l}>{l}</p>)}
      {r.filas && (
        <dl className="divide-y divide-gray-100">
          {r.filas.map(([a, b]) => (
            <div key={a} className="flex flex-wrap items-baseline justify-between gap-x-4 py-2">
              <dt className="text-muted-foreground">{a}</dt>
              <dd className="font-medium tabular-nums">{b}</dd>
            </div>
          ))}
        </dl>
      )}
      {r.borrador && (hechas.includes(-1) ? <Hecho /> : (
        <div className="border-t border-gray-100 pt-3">
          <p className="mb-3 text-sm text-muted-foreground">Irá a {MEAL_LABELS[r.borrador.comida]}, {nombreDia(r.borrador.dia, datos.hoy)}.</p>
          <Describir
            inicial={r.borrador.frase}
            foods={datos.foods}
            usos={datos.usos}
            onAdd={(items) => { addFoods(r.borrador!.dia, r.borrador!.comida, items); onHecha(-1); }}
          />
        </div>
      ))}
      {r.propuestas && r.propuestas.length > 0 && (
        <ul className="space-y-3">
          {r.propuestas.map((p, i) => <Oferta key={p.titulo} p={p} hecha={hechas.includes(i)} onAceptar={() => { aplicar(p.cambio); onHecha(i); }} />)}
        </ul>
      )}
      {r.enlace && <Button asChild variant="outline" className="h-11 w-full"><Link href={r.enlace.a}>{r.enlace.texto}</Link></Button>}
      {r.ejemplos && <Ejemplos lista={r.ejemplos} onElegir={onElegir} />}
    </article>
  );
}

const Hecho = () => <p className="flex items-center gap-1 font-medium text-primary"><Check className="h-5 w-5" /> Aceptado</p>;

function Oferta({ p, hecha, onAceptar }: { p: Propuesta; hecha: boolean; onAceptar: () => void }) {
  return (
    <li className="rounded-xl border border-gray-200 p-3">
      <p className="font-medium">{p.titulo}</p>
      {p.detalle && <p className="text-sm text-muted-foreground">{p.detalle}</p>}
      <div className="mt-2">{hecha ? <Hecho /> : <Button className="h-11 w-full" onClick={onAceptar}>{p.boton}</Button>}</div>
    </li>
  );
}
