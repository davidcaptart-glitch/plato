import { useMemo, useState } from 'react';
import { ChevronDown, Search, X } from 'lucide-react';
import { MacroPills } from '@/components/diary/MacroPills';
import { aNumero, aTexto } from '@/components/plan/campos';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { genericoDe } from '@/data/genericos';
import type { FoodItem } from '@/data/types';
import { cifra, nutritionFor, sumarNutrientes } from '@/lib/nutrition';
import { cn } from '@/lib/utils';
import { borradorDe, candidatos, gramosDe, type Linea } from '@/reconocer/borrador';
import { AvisoAlergia } from './AvisoAlergia';

interface Fila extends Linea {
  clave: number;
  /** Los gramos, tal como se escriben. */
  valor: string;
}
const GRAMOS_MAX = 5000;
const conValor = (l: Linea, clave: number): Fila => ({ ...l, clave, valor: l.gramos > 0 ? aTexto(l.gramos) : '' });
const gramosFila = (f: Fila) => aNumero(f.valor) ?? 0;
const cantidadMal = (f: Fila) => !(gramosFila(f) > 0 && gramosFila(f) <= GRAMOS_MAX);

/** Escribe o dicta todo de una vez. Sale un borrador que se corrige antes de guardar. */
export function Describir({ inicial, foods, usos, onAdd }: {
  inicial: string;
  foods: FoodItem[];
  usos: (codigo: string) => number;
  onAdd: (items: Array<{ food: FoodItem; grams: number }>) => void;
}) {
  const [texto, setTexto] = useState(inicial);
  const [leido, setLeido] = useState(inicial.trim());
  const [filas, setFilas] = useState<Fila[]>(() => borradorDe(inicial, foods, usos).map(conValor));

  const leer = () => {
    setFilas(borradorDe(texto, foods, usos).map(conValor));
    setLeido(texto.trim());
  };
  const cambiar = (clave: number, c: Partial<Fila>) => setFilas((fs) => fs.map((f) => (f.clave === clave ? { ...f, ...c } : f)));
  const elegir = (f: Fila, food: FoodItem) => {
    const { gramos, aproximado } = gramosDe(food, f.trozo);
    cambiar(f.clave, { food, elegirEstado: false, dudoso: false, gramos, aproximado, valor: aTexto(gramos) });
  };

  const sinResolver = filas.filter((f) => !f.food || cantidadMal(f));
  const total = useMemo(() => sumarNutrientes(filas.flatMap((f) => (f.food ? [nutritionFor(f.food, gramosFila(f))] : []))), [filas]);
  const pendiente = texto.trim() !== leido;

  return (
    <div className="space-y-4">
      <div className="space-y-2">
        <label htmlFor="frase" className="text-sm font-medium">¿Qué has comido?</label>
        <Textarea
          id="frase"
          rows={3}
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          placeholder="Dos huevos, 80 g de arroz crudo y una manzana"
          className="text-base"
        />
        <p className="text-xs text-muted-foreground">También puedes dictarlo con el micrófono de tu teclado. Se lee en el móvil, sin enviarlo a ningún sitio.</p>
        {(pendiente || !filas.length) && <Button className="h-11 w-full" disabled={!texto.trim()} onClick={leer}>Leer</Button>}
        {!filas.length && leido && !pendiente && <p role="alert" className="text-sm text-destructive">No he encontrado ningún alimento en ese texto.</p>}
      </div>

      {filas.length > 0 && !pendiente && (
        <>
          <ul className="space-y-2">
            {filas.map((f) => (
              <FilaBorrador
                key={`${leido}-${f.clave}`}
                f={f}
                foods={foods}
                usos={usos}
                onElegir={(food) => elegir(f, food)}
                onValor={(valor) => cambiar(f.clave, { valor, aproximado: false })}
                onQuitar={() => setFilas((fs) => fs.filter((x) => x.clave !== f.clave))}
              />
            ))}
          </ul>
          <div className="sticky bottom-0 space-y-2 border-t border-gray-100 bg-white pb-1 pt-3">
            <MacroPills n={total} />
            {sinResolver.length > 0 && (
              <p className="text-sm text-amber-800">Falta completar: {sinResolver.map((f) => f.consulta).join(', ')}.</p>
            )}
            <Button
              className="h-12 w-full text-base"
              disabled={sinResolver.length > 0}
              onClick={() => onAdd(filas.map((f) => ({ food: f.food!, grams: gramosFila(f) })))}
            >
              Añadir {filas.length} {filas.length === 1 ? 'alimento' : 'alimentos'}
            </Button>
          </div>
        </>
      )}
    </div>
  );
}

function FilaBorrador({ f, foods, usos, onElegir, onValor, onQuitar }: {
  f: Fila;
  foods: FoodItem[];
  usos: (codigo: string) => number;
  onElegir: (food: FoodItem) => void;
  onValor: (v: string) => void;
  onQuitar: () => void;
}) {
  const [abierta, setAbierta] = useState(false);
  const [busca, setBusca] = useState('');
  const buscando = abierta || (!f.food && !f.elegirEstado);
  const lista = busca.trim() ? candidatos(busca, foods, usos) : f.opciones;
  const elegir = (food: FoodItem) => {
    onElegir(food);
    setAbierta(false);
    setBusca('');
  };
  return (
    <li className="rounded-xl border border-gray-200 p-3" aria-label={f.texto}>
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <p className="text-xs text-muted-foreground">«{f.texto}»</p>
          {f.food ? (
            <button type="button" aria-expanded={abierta} onClick={() => setAbierta(!abierta)} className="flex min-h-9 items-center gap-1 text-left font-medium">
              {f.food.name} <ChevronDown aria-hidden className={cn('h-4 w-4 flex-none text-muted-foreground transition-transform', abierta && 'rotate-180')} />
            </button>
          ) : (
            <p className="py-1.5 font-medium">{f.elegirEstado ? '¿Cómo lo has pesado?' : 'No lo encuentro. Búscalo con otro nombre o quítalo.'}</p>
          )}
        </div>
        <button type="button" onClick={onQuitar} aria-label={`Quitar ${f.consulta}`} className="-mr-1 -mt-1 flex h-10 w-10 flex-none items-center justify-center rounded-full text-muted-foreground hover:bg-muted">
          <X className="h-4 w-4" />
        </button>
      </div>

      {f.elegirEstado && (
        <div className="mt-1 flex flex-wrap gap-2">
          {f.opciones.map((o) => (
            <Button key={o.barcode} variant="outline" className="h-auto min-h-11 flex-1 whitespace-normal py-2" onClick={() => elegir(o)}>
              <span>{o.name}<span className="block text-xs font-normal text-muted-foreground">{cifra(o.nutritionalInfo, 'calories')} kcal/100 g</span></span>
            </Button>
          ))}
        </div>
      )}

      {f.food && (
        <>
          <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
            <span className="flex items-center gap-1.5">
              <Input inputMode="decimal" aria-label={`Gramos de ${f.food.name}`} aria-invalid={cantidadMal(f)} value={f.valor} onFocus={(e) => e.target.select()} onChange={(e) => onValor(e.target.value)} className="h-10 w-20 text-center text-base tabular-nums" />
              g{f.aproximado && <span className="text-muted-foreground">aprox.</span>}
            </span>
            <span className="tabular-nums text-muted-foreground">
              {cifra(nutritionFor(f.food, gramosFila(f)), 'calories')} kcal · {cifra(nutritionFor(f.food, gramosFila(f)), 'protein')} g de proteína
            </span>
          </div>
          {gramosFila(f) > GRAMOS_MAX && <p role="alert" className="mt-1 text-xs text-destructive">Como mucho, {aTexto(GRAMOS_MAX)} g.</p>}
          {f.dudoso && <p className="mt-1.5 text-xs font-medium text-amber-800">Solo coincide en parte. Comprueba que es este.</p>}
          {genericoDe(f.food.barcode)?.nota && <p className="mt-1.5 text-xs text-muted-foreground">Aproximado: {genericoDe(f.food.barcode)!.nota}.</p>}
          <AvisoAlergia corto alimentos={[f.food]} className="mt-1.5" />
        </>
      )}

      {buscando && (
        <div className="mt-2 space-y-2">
          <div className="relative">
            <Search aria-hidden className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar otro" aria-label={`Buscar otro alimento para ${f.consulta}`} className="h-10 pl-9 text-base" />
          </div>
          <div className="flex flex-wrap gap-1.5">
            {lista.slice(0, 8).map((o) => (
              <button key={o.barcode} type="button" onClick={() => elegir(o)} className={cn('min-h-9 rounded-full border px-3 py-1 text-left text-sm', o.barcode === f.food?.barcode ? 'border-primary bg-primary/10 text-primary' : 'border-gray-200')}>
                {o.name}{o.brand && ` · ${o.brand}`}
              </button>
            ))}
            {busca.trim() && !lista.length && <p className="text-sm text-muted-foreground">Nada con ese nombre. Puedes quitarlo y crearlo después a mano.</p>}
          </div>
        </div>
      )}
    </li>
  );
}
