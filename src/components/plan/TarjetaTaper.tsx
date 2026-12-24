import { Link } from 'wouter';
import { ChevronRight, CookingPot } from 'lucide-react';
import { useTaper } from '@/hooks/suite';

/** La orden que Plato le da a Táper y si su menú cumple. Los platos se ven allí. */
export function TarjetaTaper() {
  const { estado } = useTaper();
  if (!estado) return null;
  const { orden, cumple, caducada, alDia } = estado;
  const texto = !orden || caducada ? 'Le pido a Táper un menú con estos números y miro si cumple.'
    : !alDia ? 'Tus objetivos han cambiado o quedan pocos días: actualiza la orden.'
      : !cumple ? 'Orden enviada. Falta aceptarla en Táper.'
        : cumple.pasado ? 'El menú se pasa del presupuesto.'
          : `Tu menú cumple ${cumple.cumplen} de ${cumple.conMenu} días. Los platos y la compra se ven en Táper.`;
  return (
    <Link href="/taper" className="flex items-center gap-3 rounded-2xl bg-white p-4 shadow-sm">
      <span className="flex h-10 w-10 flex-none items-center justify-center rounded-xl bg-primary/10 text-primary"><CookingPot className="h-5 w-5" aria-hidden="true" /></span>
      <span className="min-w-0 flex-1">
        <span className="block font-semibold">Orden a Táper</span>
        <span className="block text-sm text-muted-foreground">{texto}</span>
      </span>
      <ChevronRight className="h-5 w-5 flex-none text-gray-400" aria-hidden="true" />
    </Link>
  );
}
