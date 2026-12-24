import { Link } from 'wouter';
import { ChevronRight, Dumbbell } from 'lucide-react';
import { useCoordinacion } from '@/hooks/entrenos';

/** Entrada en Consulta a la semana de las otras apps. Solo sale si ha llegado algo de ellas. */
export function TarjetaEntrenos() {
  const c = useCoordinacion();
  if (!c || (!c.llegan.length && !c.propuestas.length)) return null;
  const n = c.propuestas.length;
  const [titulo, texto] = n ? ['Entrenos por revisar', n === 1 ? 'Hay un día que no coincide con tu plan.' : `Hay ${n} días que no coinciden con tu plan.`]
    : c.choques.length ? ['Tu semana de entrenos', c.choques.length === 1 ? 'Una sesión de pierna choca con una carrera.' : `${c.choques.length} sesiones de pierna chocan con carreras.`]
      : ['Tu semana de entrenos', 'Tus carreras y tu fuerza encajan.'];
  return (
    <Link href="/entrenos" className="flex items-center gap-3 rounded-2xl bg-white p-4 shadow-sm">
      <span className="flex h-10 w-10 flex-none items-center justify-center rounded-xl bg-primary/10 text-primary"><Dumbbell className="h-5 w-5" aria-hidden="true" /></span>
      <span className="min-w-0 flex-1">
        <span className="block font-semibold">{titulo}</span>
        <span className="block text-sm text-muted-foreground">{texto}</span>
      </span>
      <ChevronRight className="h-5 w-5 flex-none text-gray-400" aria-hidden="true" />
    </Link>
  );
}
