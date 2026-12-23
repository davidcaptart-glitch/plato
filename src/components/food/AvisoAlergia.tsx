import { TriangleAlert } from 'lucide-react';
import { avisoAlergenos, nombrar, type AlergenosAlimento } from '@/data/alergenos';
import { useFoods } from '@/hooks/data';
import { usePlan } from '@/hooks/plan';
import { cn } from '@/lib/utils';

/**
 * Avisa si algo choca con los alérgenos del perfil. Sin alérgenos en el perfil no pinta nada.
 * `corto` es para listas: calla cuando no consta el alérgeno. La ficha completa sí lo cuenta.
 */
export function AvisoAlergia({ alimentos, corto, className }: {
  alimentos: ReadonlyArray<{ barcode: string; alergenos?: AlergenosAlimento }>;
  corto?: boolean;
  className?: string;
}) {
  const { plan } = usePlan();
  const { foods } = useFoods();
  const evita = plan?.perfil?.alergenos ?? [];
  if (!evita.length) return null;
  // Manda la ficha guardada, que puede estar más al día que la copia del diario o de un plato.
  const fichas = alimentos.map((a) => foods.find((f) => f.barcode === a.barcode) ?? a);
  const aviso = avisoAlergenos(evita, fichas);
  if (!aviso || (corto && aviso.nivel === 'no_declarado')) return null;
  const que = nombrar(aviso.cuales);
  const texto = {
    contiene: `Contiene ${que}`,
    trazas: `Puede llevar trazas de ${que}`,
    desconocido: corto ? 'Alérgenos sin confirmar' : `No sé si lleva ${que}. Mira la etiqueta antes de comerlo.`,
    no_declarado: `En su ficha no consta ${que}. Compruébalo en la etiqueta: puede haber errores.`,
  }[aviso.nivel];
  const color = { contiene: 'text-red-700', trazas: 'text-amber-800', desconocido: 'text-amber-800', no_declarado: 'text-muted-foreground' }[aviso.nivel];
  const fondo = { contiene: 'bg-red-50', trazas: 'bg-amber-50', desconocido: 'bg-amber-50', no_declarado: 'bg-gray-50' }[aviso.nivel];
  return (
    <span role={corto ? undefined : 'note'} className={cn('flex items-start gap-1.5 font-medium', corto ? 'text-xs' : cn('rounded-xl p-3 text-sm', fondo), color, className)}>
      {aviso.nivel !== 'no_declarado' && <TriangleAlert aria-hidden className={cn('flex-none', corto ? 'mt-px h-3.5 w-3.5' : 'mt-0.5 h-4 w-4')} />}
      {texto}
    </span>
  );
}
