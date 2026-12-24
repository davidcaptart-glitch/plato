import { Link } from 'wouter';
import { Button } from '@/components/ui/button';
import { cerrarDia, usePorCerrar } from '@/hooks/comido';
import { setSelectedDay } from '@/hooks/useSelectedDay';
import { dayNoon, relativeDayLabel, type DayKey } from '@/lib/dates';
import { Tarjeta } from './campos';

/** Táper ya ha contado el menú: solo falta saber si hubo algo más. Un toque por día. */
export function CerrarDia({ hoy }: { hoy: DayKey }) {
  const [dia] = usePorCerrar();
  if (!dia) return null;
  const nombre = (relativeDayLabel(dia.dia, hoy) ?? `El ${dayNoon(dia.dia).toLocaleDateString('es-ES', { weekday: 'long' })}`).toLowerCase();
  const titulo = nombre.charAt(0).toUpperCase() + nombre.slice(1);
  return (
    <Tarjeta titulo={dia.otra ? `${titulo} comiste otra cosa` : `${titulo}, ¿comiste algo fuera del menú?`}>
      <p className="text-sm">{dia.otra ? 'Táper me dice que no todo fue lo previsto. Añade lo que comiste y ese día contará.' : 'Lo de Táper ya está apuntado. Dime si hubo algo más, como el desayuno o un picoteo.'}</p>
      <div className="mt-3 flex gap-2">
        {!dia.otra && <Button variant="outline" className="h-11 flex-1" onClick={() => cerrarDia(dia.dia)}>Nada más</Button>}
        <Button asChild className="h-11 flex-1"><Link href="/diary" onClick={() => setSelectedDay(dia.dia)}>Añadir</Link></Button>
      </div>
    </Tarjeta>
  );
}
