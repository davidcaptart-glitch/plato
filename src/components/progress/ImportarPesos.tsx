import { useMemo, useRef, useState } from 'react';
import { FileUp } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { leerPesos, soloNuevos, textoDe, type Orden, type Unidad } from '@/data/pesosCsv';
import { addWeights, deleteWeights } from '@/data/weight';
import { useWeights } from '@/hooks/data';
import { useUid } from '@/lib/auth';
import { background } from '@/lib/notify';
import { cn } from '@/lib/utils';

const kg = (n: number) => `${n.toLocaleString('es-ES', { maximumFractionDigits: 1 })} kg`;
const fecha = (t: number) => new Date(t).toLocaleDateString('es-ES', { day: 'numeric', month: 'short', year: 'numeric' });

/** Trae pesajes de un CSV. Enseña qué va a entrar y no guarda nada hasta confirmarlo. */
export function ImportarPesos({ onClose }: { onClose: () => void }) {
  const uid = useUid();
  const { logs, ready } = useWeights(1000);
  const [texto, setTexto] = useState<string | null>(null);
  const [aviso, setAviso] = useState('');
  const [orden, setOrden] = useState<Orden>();
  const [unidad, setUnidad] = useState<Unidad>();
  const input = useRef<HTMLInputElement>(null);
  const lectura = useMemo(() => (texto === null ? null : leerPesos(texto, { orden, unidad })), [texto, orden, unidad]);
  const nuevos = useMemo(() => (lectura ? soloNuevos(lectura.pesajes, logs) : []), [lectura, logs]);

  const abrir = async (f: File | undefined) => {
    if (!f) return;
    setAviso('');
    setTexto(null);
    setOrden(undefined);
    setUnidad(undefined);
    try {
      const t = await textoDe(f);
      const l = leerPesos(t);
      if (!l) setAviso('No encuentro una columna de fecha y otra de peso. Exporta los pesajes como CSV desde la app de tu báscula.');
      // Con la unidad sin elegir, unas libras altas parecen kilos imposibles: eso se resuelve preguntando.
      else if (!l.pesajes.length && !l.descartados) setAviso('Ese archivo no tiene ningún pesaje.');
      else setTexto(t);
    } catch (e) {
      setAviso((e as Error).message === 'excel' ? 'Es un archivo de Excel o un ZIP. Ábrelo y guárdalo como CSV.' : 'No he podido leer ese archivo.');
    }
  };

  const falta = !!lectura && ((lectura.dudaUnidad && !unidad) || (!!lectura.dudaOrden && !orden));
  const importar = () => {
    background(addWeights(uid, nuevos), 'No se han podido guardar los pesajes');
    toast.success(nuevos.length === 1 ? '1 pesaje importado' : `${nuevos.length} pesajes importados`, {
      action: { label: 'Deshacer', onClick: () => background(deleteWeights(uid, nuevos.map((n) => n.id))) },
    });
    onClose();
  };
  const pesos = nuevos.map((n) => n.weight);
  const ultimo = nuevos.at(-1);
  const repetidos = lectura ? lectura.pesajes.length - nuevos.length : 0;

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader className="text-left">
          <DialogTitle>Importar pesajes</DialogTitle>
          <DialogDescription>Elige el CSV que exporta la app de tu báscula o Garmin Connect. Se lee en el móvil y no se envía a ningún sitio.</DialogDescription>
        </DialogHeader>
        <input ref={input} type="file" accept=".csv,.txt,.tsv,text/csv,text/plain,text/comma-separated-values,application/vnd.ms-excel" className="hidden" aria-label="Archivo de pesajes" onChange={(e) => { void abrir(e.target.files?.[0]); e.target.value = ''; }} />
        <Button variant="outline" className="h-12" onClick={() => input.current?.click()}><FileUp /> {texto === null ? 'Elegir archivo' : 'Elegir otro archivo'}</Button>
        {aviso && <p role="alert" className="text-sm text-destructive">{aviso}</p>}
        {lectura && (
          <>
            {lectura.dudaUnidad && <Pregunta titulo="El archivo no dice la unidad. ¿En qué está?" valor={unidad} opciones={[['kg', 'Kilos'], ['lb', 'Libras']]} onElegir={setUnidad} />}
            {lectura.dudaOrden && <Pregunta titulo={`¿Cómo se lee ${lectura.dudaOrden}?`} valor={orden} opciones={[['dm', 'Día / mes'], ['md', 'Mes / día']]} onElegir={setOrden} />}
            {!falta && ready && (
              <div className="rounded-xl bg-gray-50 p-3 text-sm">
                {ultimo ? (
                  <>
                    <p className="font-semibold">{nuevos.length === 1 ? '1 pesaje nuevo' : `${nuevos.length} pesajes nuevos`}</p>
                    <p>Del {fecha(nuevos[0].date)} al {fecha(ultimo.date)}, entre {kg(Math.min(...pesos))} y {kg(Math.max(...pesos))}.</p>
                    {ultimo.date > (logs[0]?.date ?? 0) && <p className="mt-1">El más reciente, {kg(ultimo.weight)}, pasará a ser tu peso actual y Plato recalculará tus objetivos con él.</p>}
                  </>
                ) : <p>No hay pesajes nuevos.</p>}
                {repetidos > 0 && <p className="mt-1 text-muted-foreground">{repetidos === 1 ? 'Un día ya tiene pesaje y no se toca.' : `${repetidos} días ya tienen pesaje y no se tocan.`}</p>}
                {lectura.descartados > 0 && <p className="mt-1 text-amber-800">{lectura.descartados === 1 ? 'Una fila no se usa' : `${lectura.descartados} filas no se usan`}: fecha ilegible o futura, o peso fuera de 35–250 kg.</p>}
                <p className="mt-1 text-muted-foreground">De cada día se usa el primer pesaje.</p>
              </div>
            )}
            <Button className="h-12 text-base" disabled={falta || !ready || !nuevos.length} onClick={importar}>Importar {nuevos.length > 0 && !falta ? nuevos.length : ''}</Button>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

function Pregunta<T extends string>({ titulo, valor, opciones, onElegir }: { titulo: string; valor?: T; opciones: ReadonlyArray<readonly [T, string]>; onElegir: (v: T) => void }) {
  return (
    <div role="group" aria-label={titulo}>
      <p className="mb-1.5 text-sm font-medium">{titulo}</p>
      <div className="flex gap-2">
        {opciones.map(([v, nombre]) => (
          <Button key={v} variant="outline" aria-pressed={valor === v} className={cn('h-11 flex-1', valor === v && 'border-primary bg-primary/10 text-primary')} onClick={() => onElegir(v)}>{nombre}</Button>
        ))}
      </div>
    </div>
  );
}
