import { useEffect, useRef, useState } from 'react';
import { Camera, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { leerEtiqueta, type Etiqueta } from '@/reconocer/etiqueta';
import { cerrarLector, leerFoto } from '@/reconocer/ocr';

/** Foto de la tabla nutricional → valores propuestos. Se lee en el móvil y la foto no se guarda. */
export function LeerEtiqueta({ onLeida }: { onLeida: (e: Etiqueta) => void }) {
  const camara = useRef<HTMLInputElement>(null);
  const galeria = useRef<HTMLInputElement>(null);
  const [foto, setFoto] = useState<string | null>(null);
  const [leyendo, setLeyendo] = useState<number | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const vivo = useRef(true);

  useEffect(() => {
    vivo.current = true;
    return () => { vivo.current = false; void cerrarLector(); };
  }, []);
  useEffect(() => () => { if (foto) URL.revokeObjectURL(foto); }, [foto]);

  const leer = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const archivo = e.target.files?.[0];
    e.target.value = '';
    if (!archivo) return;
    setFoto(URL.createObjectURL(archivo));
    setAviso(null);
    setLeyendo(0);
    try {
      const r = leerEtiqueta(await leerFoto(archivo, (n) => vivo.current && setLeyendo(n)));
      if (!vivo.current) return;
      const leidos = Object.keys(r.valores).length;
      if (!leidos) return setAviso('No he podido leer la tabla. Repite la foto más cerca, recta y con luz, o escribe los valores.');
      onLeida(r);
      setAviso([
        !r.por100 && 'No veo la columna «por 100 g». Comprueba que los valores no sean por ración.',
        r.dudosos.length ? 'Compara con la etiqueta los campos marcados.' : 'Compara los valores con la etiqueta antes de guardar.',
        leidos < 7 && 'Lo que no se ha podido leer sigue como estaba.',
      ].filter(Boolean).join(' '));
    } catch {
      if (vivo.current) setAviso(navigator.onLine === false
        ? 'La primera vez hace falta conexión para bajar el lector. Mientras tanto, escribe los valores.'
        : 'No se ha podido leer la foto. Prueba otra vez o escribe los valores.');
    } finally {
      if (vivo.current) setLeyendo(null);
    }
  };

  const ocupado = leyendo !== null;
  return (
    <div className="space-y-2">
      <input ref={camara} type="file" accept="image/*" capture="environment" className="hidden" onChange={leer} aria-label="Foto de la etiqueta" tabIndex={-1} />
      <input ref={galeria} type="file" accept="image/*" className="hidden" onChange={leer} aria-label="Foto guardada de la etiqueta" tabIndex={-1} />
      <div className="flex gap-2">
        <Button type="button" variant="outline" className="h-11 flex-1" disabled={ocupado} onClick={() => camara.current?.click()}>
          {ocupado ? <Loader2 className="animate-spin" /> : <Camera />}
          {ocupado ? (leyendo ? `Leyendo… ${Math.round(leyendo * 100)} %` : 'Preparando…') : 'Leer etiqueta'}
        </Button>
        <Button type="button" variant="ghost" className="h-11" disabled={ocupado} onClick={() => galeria.current?.click()}>Elegir foto</Button>
      </div>
      {!foto && (
        <p className="text-xs text-muted-foreground">
          Encuadra solo la tabla, recta y con luz. La foto no sale del móvil. La primera vez se bajan unos 6 MB.
        </p>
      )}
      {foto && <img src={foto} alt="Etiqueta fotografiada" className="max-h-60 w-full rounded-md border border-border object-contain" />}
      <p role="status" className="text-sm">{aviso}</p>
    </div>
  );
}
