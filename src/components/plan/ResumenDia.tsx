import type { DayView } from '@/data/dayView';
import type { ObjetivoDia } from '@/plan/calculo';
import { MACRO_COLORS } from '@/components/diary/MacroPills';
import { cifra, cobertura } from '@/lib/nutrition';

const miles = (n: number) => Math.round(n).toLocaleString('es-ES', { useGrouping: true });

function Barra({ valor, meta, color, alto = 'h-1.5' }: { valor: number; meta: number; color: string; alto?: string }) {
  return (
    <div className={`${alto} overflow-hidden rounded-full bg-gray-100`}>
      <div className="h-full rounded-full transition-[width] duration-500" style={{ width: `${meta > 0 ? Math.min(100, (valor / meta) * 100) : 0}%`, background: color }} />
    </div>
  );
}

/** Calorías y macros del día: lo que toca y lo que ya está registrado. */
export function ResumenDia({ objetivo: o, dia }: { objetivo: ObjetivoDia; dia: DayView }) {
  const comido = dia.nutrition;
  const items = Object.values(dia.meals).flatMap((m) => m.entries.map((e) => e.item));
  const fibra = cobertura(items, 'fiber');
  const quedan = o.kcal - Math.round(comido.calories);
  const macros = [
    ['Proteína', 'protein', o.proteina, MACRO_COLORS.protein],
    ['Hidratos', 'carbs', o.hidratos, MACRO_COLORS.carbs],
    ['Grasa', 'fat', o.grasa, MACRO_COLORS.fat],
  ] as const;
  return (
    <div>
      <div className="flex items-end justify-between gap-3">
        <p className="text-5xl font-bold leading-none tracking-tight tabular-nums" data-testid="kcal">
          {miles(o.kcal)} <span className="text-lg font-medium tracking-normal text-muted-foreground">kcal</span>
        </p>
        <p className="pb-0.5 text-right text-sm tabular-nums text-muted-foreground">
          {comido.calories > 0 && <>Llevas {miles(comido.calories)}<br /></>}
          <span className="font-medium text-foreground">{quedan >= 0 ? `Quedan ${miles(quedan)}` : `${miles(-quedan)} de más`}</span>
        </p>
      </div>
      <div className="mt-3"><Barra valor={comido.calories} meta={o.kcal} color="hsl(var(--primary))" alto="h-2.5" /></div>
      <dl className="mt-4 grid grid-cols-3 gap-3">
        {macros.map(([nombre, clave, meta, color]) => (
          <div key={nombre} data-testid={nombre}>
            <dt className="text-sm text-muted-foreground">{nombre}</dt>
            <dd className="mb-1.5 text-xl font-semibold tabular-nums">{meta} g</dd>
            <Barra valor={comido[clave]} meta={meta} color={color} />
            <dd className="mt-1 text-xs tabular-nums text-muted-foreground">{cifra(comido, clave)} g registrados</dd>
          </div>
        ))}
      </dl>
      {items.length > 0 && (
        <p className="mt-3 border-t border-gray-100 pt-3 text-sm tabular-nums text-muted-foreground" data-testid="fibra">
          Fibra: {cifra(comido, 'fiber')} de {o.fibra} g
          {fibra.con < fibra.total && `, con dato en ${fibra.con} de ${fibra.total} ${fibra.total === 1 ? 'alimento' : 'alimentos'}`}
        </p>
      )}
      {macros.some(([, k]) => comido.sinDato?.includes(k)) && (
        <p className="mt-1 text-sm text-muted-foreground">«≥» y «?» indican que a algún alimento le falta ese dato: el total real puede ser mayor.</p>
      )}
    </div>
  );
}
