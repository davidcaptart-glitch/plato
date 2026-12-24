import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { normalizarCarga, RANGOS } from '@/plan/calculo';
import type { Carga, Intensidad, TipoBoxeo, TipoRunning } from '@/plan/tipos';
import { aNumero, aTexto, Campo, Opciones } from './campos';

export { textoCarga } from '@/plan/textoCarga';

/** Editor de la carga de un día, sea de la semana tipo o de una fecha concreta. */
export function CargaDialog({
  titulo, descripcion, carga, onGuardar, onRestaurar, onCerrar,
}: {
  titulo: string; descripcion: string; carga: Carga; onGuardar: (c: Carga) => void; onRestaurar?: () => void; onCerrar: () => void;
}) {
  const [run, setRun] = useState<TipoRunning | 'no'>(carga.running?.tipo ?? 'no');
  const [km, setKm] = useState(carga.running?.km ? aTexto(carga.running.km) : '');
  const [reloj, setReloj] = useState(aTexto(carga.running?.kcalReloj));
  const [fuerza, setFuerza] = useState<Intensidad | 'no'>(carga.fuerza?.intensidad ?? 'no');
  const [min, setMin] = useState(aTexto(carga.fuerza?.minutos));
  const [boxeo, setBoxeo] = useState<TipoBoxeo | 'no'>(carga.boxeo?.tipo ?? 'no');
  const [minBox, setMinBox] = useState(aTexto(carga.boxeo?.minutos));
  const [fuerte, setFuerte] = useState<Intensidad>(carga.boxeo?.intensidad ?? 'media');
  const [errores, setErrores] = useState<{ km?: string; reloj?: string; min?: string; minBox?: string }>({});

  const guardar = () => {
    const e: typeof errores = {};
    const nKm = aNumero(km);
    const nReloj = aNumero(reloj);
    const nMin = aNumero(min);
    if (run !== 'no') {
      if (km.trim() ? nKm === undefined || nKm > RANGOS.km[1] : !nReloj) e.km = 'Escribe los kilómetros, hasta 100, o las kcal del reloj.';
      if (reloj.trim() && (nReloj === undefined || nReloj > 10000)) e.reloj = 'Escribe solo el número de kcal.';
    }
    if (fuerza !== 'no' && (!nMin || nMin > RANGOS.minutos[1])) e.min = 'Escribe los minutos, entre 1 y 300.';
    const nBox = aNumero(minBox);
    if (boxeo !== 'no' && (!nBox || nBox > RANGOS.minutos[1])) e.minBox = 'Escribe los minutos, entre 1 y 300.';
    setErrores(e);
    if (Object.keys(e).length) return;
    onGuardar(normalizarCarga({
      running: run === 'no' ? null : { tipo: run, km: nKm ?? 0, kcalReloj: nReloj },
      fuerza: fuerza === 'no' ? null : { intensidad: fuerza, minutos: nMin },
      // Las kcal del reloj eran de esa sesión: si la cambias, ya no valen.
      boxeo: boxeo === 'no' ? null : { tipo: boxeo, minutos: nBox, intensidad: fuerte, ...(carga.boxeo?.minutos === nBox ? { kcalReloj: carga.boxeo?.kcalReloj } : {}) },
    }));
    onCerrar();
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onCerrar()}>
      <DialogContent onOpenAutoFocus={(e) => e.preventDefault()}>
        <DialogHeader className="text-left">
          <DialogTitle>{titulo}</DialogTitle>
          <DialogDescription>{descripcion}</DialogDescription>
        </DialogHeader>
        <Opciones etiqueta="Running" valor={run} onCambio={setRun} opciones={[['no', 'Nada'], ['suave', 'Suave'], ['duro', 'Duro o series'], ['larga', 'Tirada larga']]} />
        {run !== 'no' && (
          <div className="grid grid-cols-2 gap-3">
            <Campo etiqueta="Distancia" unidad="km" valor={km} onCambio={setKm} error={errores.km} />
            <Campo etiqueta="Reloj (opcional)" unidad="kcal" valor={reloj} onCambio={setReloj} error={errores.reloj} />
          </div>
        )}
        <Opciones etiqueta="Fuerza" valor={fuerza} onCambio={setFuerza} opciones={[['no', 'Nada'], ['suave', 'Suave'], ['media', 'Media'], ['dura', 'Dura']]} />
        {fuerza !== 'no' && <Campo etiqueta="Duración" unidad="min" valor={min} onCambio={setMin} error={errores.min} />}
        <Opciones etiqueta="Boxeo" valor={boxeo} onCambio={setBoxeo} opciones={[['no', 'Nada'], ['sombra', 'Sombra'], ['pies', 'Pies'], ['saco', 'Saco']]} />
        {boxeo !== 'no' && (
          <>
            <Campo etiqueta="Minutos de boxeo" unidad="min" valor={minBox} onCambio={setMinBox} error={errores.minBox} />
            <Opciones etiqueta="Intensidad del boxeo" valor={fuerte} onCambio={setFuerte} opciones={[['suave', 'Suave'], ['media', 'Media'], ['dura', 'Dura']]} />
          </>
        )}
        <Button className="h-12 text-base" onClick={guardar}>Guardar</Button>
        {onRestaurar && <Button variant="ghost" onClick={() => { onRestaurar(); onCerrar(); }}>Volver a mi semana tipo</Button>}
      </DialogContent>
    </Dialog>
  );
}
