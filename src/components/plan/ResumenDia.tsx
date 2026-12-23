import type { NutritionTotals } from '@/data/types';
import type { ObjetivoDia } from '@/plan/calculo';
import { MACRO_COLORS } from '@/components/diary/MacroPills';

const miles = (n: number) => Math.round(n).toLocaleString('es-ES', { useGrouping: true });

function Barra({ valor, meta, color, alto = 'h-1.5' }: { valor: number; meta: number; color: string; alto?: string }) {
  return (
    <div className={`${alto} overflow-hidden rounded-full bg-gray-100`}>
      <div className="h-full rounded-full transition-[width] duration-500" style={{ width: `${meta > 0 ? Math.min(100, (valor / meta) * 100) : 0}%`, background: color }} />
    </div>
  );
}

/** Calorías y macros del día: lo que toca y lo que ya está registrado. */
export function ResumenDia({ objetivo: o, comido }: { objetivo: ObjetivoDia; comido: NutritionTotals }) {
  const quedan = o.kcal - Math.round(comido.calories);
  const macros = [
    ['Proteína', comido.protein, o.proteina, MACRO_COLORS.protein],
    ['Hidratos', comido.carbs, o.hidratos, MACRO_COLORS.carbs],
    ['Grasa', comido.fat, o.grasa, MACRO_COLORS.fat],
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
        {macros.map(([nombre, valor, meta, color]) => (
          <div key={nombre} data-testid={nombre}>
            <dt className="text-sm text-muted-foreground">{nombre}</dt>
            <dd className="mb-1.5 text-xl font-semibold tabular-nums">{meta} g</dd>
            <Barra valor={valor} meta={meta} color={color} />
            <dd className="mt-1 text-xs tabular-nums text-muted-foreground">{Math.round(valor)} g registrados</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
