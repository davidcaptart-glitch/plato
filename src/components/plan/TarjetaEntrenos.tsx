import { Link } from 'wouter';
import { ChevronRight, Dumbbell } from 'lucide-react';
import { usePropuestas } from '@/hooks/entrenos';

/** Aviso en Hoy cuando otra app trae entrenos que no coinciden con el plan. */
export function TarjetaEntrenos() {
  const n = usePropuestas()?.length;
  if (!n) return null;
  return (
    <Link href="/entrenos" className="flex items-center gap-3 rounded-2xl bg-white p-4 shadow-sm">
      <span className="flex h-10 w-10 flex-none items-center justify-center rounded-xl bg-primary/10 text-primary"><Dumbbell className="h-5 w-5" aria-hidden="true" /></span>
      <span className="min-w-0 flex-1">
        <span className="block font-semibold">Entrenos por revisar</span>
        <span className="block text-sm text-muted-foreground">{n === 1 ? 'Hay un día que no coincide con tu plan.' : `Hay ${n} días que no coinciden con tu plan.`}</span>
      </span>
      <ChevronRight className="h-5 w-5 flex-none text-gray-400" aria-hidden="true" />
    </Link>
  );
}
