import { useMemo, useState } from 'react';
import { History, Loader2 } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { buildDayView } from '@/data/dayView';
import { MEAL_TYPES, type Entry, type MealType } from '@/data/types';
import { useRange } from '@/hooks/data';
import { formatPrice } from '@/lib/currency';
import { addDays, daysBetween, formatDayShort, weekdayShort, type DayKey } from '@/lib/dates';
import { mealLabel, translate, useI18n, type Lang } from '@/lib/i18n';
import { sumItems } from '@/lib/nutrition';
import { cn } from '@/lib/utils';
import { MacroPills } from './MacroPills';

const LOOKBACK_DAYS = 14;

interface PastMeal {
  key: string;
  day: DayKey;
  mealType: MealType;
  entries: Entry[];
  /** How often this combination of foods was eaten in the period. */
  times: number;
}

/** Complete meals of the last days, newest first; identical repeats are merged. */
export function pastMeals(entries: Entry[], before: DayKey): PastMeal[] {
  const byDay = new Map<DayKey, Entry[]>();
  for (const e of entries) if (e.day < before) byDay.set(e.day, [...(byDay.get(e.day) ?? []), e]);

  const seen = new Map<string, PastMeal>();
  for (const day of [...byDay.keys()].sort().reverse()) {
    const view = buildDayView(byDay.get(day));
    for (const mealType of MEAL_TYPES) {
      const list = view.meals[mealType].entries;
      if (!list.length) continue;
      // Same foods = same meal, even if the amounts differ a little; the most
      // recent version (with its amounts) is the one offered.
      const signature = [...new Set(list.map((e) => e.item.foodId || e.item.name))].sort().join('|');
      const key = `${mealType}#${signature}`;
      const existing = seen.get(key);
      if (existing) existing.times++;
      else seen.set(key, { key, day, mealType, entries: list, times: 1 });
    }
  }
  return [...seen.values()];
}

const dayLabel = (day: DayKey, today: DayKey, lang: Lang) => {
  const ago = daysBetween(day, today);
  if (ago === 1) return translate(lang, 'date.yesterday');
  if (ago < 7) return `${weekdayShort(day, lang)} · ${translate(lang, 'date.daysAgo', { n: ago })}`;
  return `${weekdayShort(day, lang)} ${formatDayShort(day)}`;
};

/** Pick a complete meal from the last two weeks and add it with one tap. */
export function PreviousMealsDialog({
  day, mealType, onPick, onClose,
}: {
  day: DayKey;
  mealType: MealType;
  onPick: (meal: PastMeal) => void;
  onClose: () => void;
}) {
  const { lang, t } = useI18n();
  const { data, ready } = useRange(addDays(day, -LOOKBACK_DAYS), addDays(day, -1));
  const [anyMeal, setAnyMeal] = useState(false);
  const all = useMemo(() => pastMeals(data ?? [], day), [data, day]);
  const same = all.filter((m) => m.mealType === mealType);
  const shown = anyMeal || same.length === 0 ? all : same;
  const targetName = mealLabel(mealType, lang);

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="flex max-h-[85dvh] flex-col gap-3 sm:max-w-xl">
        <DialogHeader className="pr-8 text-left">
          <DialogTitle className="flex items-center gap-2">
            <History className="h-5 w-5 text-primary" /> {t('prevMeals.title', { meal: targetName })}
          </DialogTitle>
          <DialogDescription>{t('prevMeals.desc')}</DialogDescription>
        </DialogHeader>

        {same.length > 0 && same.length < all.length && (
          <div className="flex gap-1.5">
            {[false, true].map((any) => (
              <button
                key={String(any)}
                type="button"
                onClick={() => setAnyMeal(any)}
                className={cn(
                  'rounded-full px-3.5 py-1.5 text-sm',
                  anyMeal === any ? 'bg-primary text-primary-foreground' : 'bg-muted text-gray-700',
                )}
              >
                {any ? t('prevMeals.all') : t('prevMeals.only', { meal: targetName.toLowerCase() })}
              </button>
            ))}
          </div>
        )}

        <div className="-mx-1 min-h-0 flex-1 overflow-y-auto px-1">
          {!ready ? (
            <div className="flex justify-center py-10"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div>
          ) : shown.length === 0 ? (
            <p className="py-10 text-center text-sm text-muted-foreground">{t('prevMeals.empty', { days: LOOKBACK_DAYS })}</p>
          ) : (
            <ul className="space-y-2">
              {shown.map((meal) => {
                const { nutrition, cost } = sumItems(meal.entries.map((e) => e.item));
                return (
                  <li key={meal.key}>
                    <button
                      type="button"
                      onClick={() => onPick(meal)}
                      className="w-full rounded-xl border border-gray-100 p-3 text-left transition-colors hover:bg-gray-50 active:bg-gray-100"
                    >
                      <div className="flex items-baseline justify-between gap-2 text-sm text-muted-foreground">
                        <span>
                          {dayLabel(meal.day, day, lang)}
                          {(anyMeal || meal.mealType !== mealType) && ` · ${mealLabel(meal.mealType, lang)}`}
                        </span>
                        {meal.times > 1 && (
                          <span className="rounded-full bg-primary/10 px-2 py-0.5 text-xs font-medium text-primary">
                            {t('prevMeals.timesIn', { times: meal.times, days: LOOKBACK_DAYS })}
                          </span>
                        )}
                      </div>
                      <div className="mt-1 line-clamp-2 font-medium leading-snug">
                        {meal.entries.map((e) => e.item.name).join(', ')}
                      </div>
                      <div className="mt-2 flex items-center justify-between gap-2">
                        <MacroPills calories={nutrition.calories} protein={nutrition.protein} carbs={nutrition.carbs} fat={nutrition.fat} size="sm" />
                        <span className="whitespace-nowrap text-sm text-muted-foreground tabular-nums">
                          {formatPrice(cost, meal.entries[0].item.currency)}
                        </span>
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
