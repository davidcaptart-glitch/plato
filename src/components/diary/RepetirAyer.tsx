import { CopyPlus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { MEAL_TYPES } from '@/data/types';
import { useDay } from '@/hooks/data';
import { useDiaryActions } from '@/hooks/useDiaryActions';
import { addDays, type DayKey } from '@/lib/dates';

/** Copia el día anterior. Solo rellena las comidas vacías, para no duplicar lo ya registrado. */
export function RepetirAyer({ dia, className }: { dia: DayKey; className?: string }) {
  const { view: ayer, ready: a } = useDay(addDays(dia, -1));
  const { view: hoy, ready: b } = useDay(dia);
  const actions = useDiaryActions();
  const entradas = MEAL_TYPES.flatMap((m) => (hoy.meals[m].entries.length ? [] : ayer.meals[m].entries));
  if (!a || !b || !entradas.length) return null;
  const parcial = MEAL_TYPES.some((m) => hoy.meals[m].entries.length);
  return (
    <Button variant="outline" className={className} onClick={() => actions.repeatDay(dia, entradas)}>
      <CopyPlus /> {parcial ? 'Completar con lo del día anterior' : 'Repetir el día anterior'}
    </Button>
  );
}
