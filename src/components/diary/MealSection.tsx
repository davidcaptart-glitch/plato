import { memo, useEffect, useState } from 'react';
import { BookmarkPlus, ChevronDown, ChevronRight, History, Plus, ScanLine } from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { MealType } from '@/data/types';
import type { MealEntry, MealView } from '@/hooks/data';
import { useLocalState } from '@/lib/useLocalState';
import { formatPrice } from '@/lib/currency';
import { mealLabel, useI18n } from '@/lib/i18n';
import { cifra } from '@/lib/nutrition';
import { cn } from '@/lib/utils';
import { FoodRow } from './FoodRow';
import { MACRO_COLORS, NeutralPill } from './MacroPills';

interface Props {
  day: string;
  meal: MealView;
  onAdd: (mealType: MealType, mode?: 'search' | 'scan') => void;
  onEdit: (entry: MealEntry, mealType: MealType) => void;
  onSaveAsMeal: (mealType: MealType) => void;
  onPrevious: (mealType: MealType) => void;
}

export const MealSection = memo(function MealSection({ day, meal, onAdd, onEdit, onSaveAsMeal, onPrevious }: Props) {
  const { lang, t } = useI18n();
  const [collapsedWhenFilled, setCollapsedWhenFilled] = useLocalState(`plato:plegado:${meal.mealType}`, false);
  const [expandedWhenEmpty, setExpandedWhenEmpty] = useState(false);
  const hasItems = meal.entries.length > 0;
  useEffect(() => {
    setExpandedWhenEmpty(false);
  }, [day, hasItems]);
  const collapsed = hasItems ? collapsedWhenFilled : !expandedWhenEmpty;
  const toggle = () => (hasItems ? setCollapsedWhenFilled(!collapsedWhenFilled) : setExpandedWhenEmpty((v) => !v));
  const n = meal.nutrition;
  const title = mealLabel(meal.mealType, lang);

  return (
    <section className="overflow-hidden rounded-2xl bg-white shadow-sm" aria-label={title}>
      <div className="flex items-center gap-1 py-3 pl-1 pr-3 sm:px-4">
        <button
          type="button"
          onClick={toggle}
          className="flex min-w-0 flex-1 items-center gap-1.5 rounded-md py-1 text-left sm:gap-3"
          aria-expanded={!collapsed}
        >
          <span className="flex h-8 w-8 flex-shrink-0 items-center justify-center text-muted-foreground">
            {collapsed ? <ChevronRight className="h-5 w-5" /> : <ChevronDown className="h-5 w-5" />}
          </span>
          <span className="flex min-w-0 flex-col sm:flex-row sm:items-center sm:gap-2.5">
            <span className="text-xl font-semibold leading-tight text-gray-900">{title}</span>
            {hasItems && (
              <span className="mt-1 flex flex-nowrap items-center gap-1 sm:mt-0">
                <span className="whitespace-nowrap rounded border border-gray-300 bg-gray-50 px-1.5 py-0.5 text-[13px] font-medium leading-5 text-gray-700 tabular-nums">
                  {Math.round(n.calories)} kcal
                </span>
                <NeutralPill className="leading-5">{formatPrice(meal.cost, meal.currency)}</NeutralPill>
              </span>
            )}
          </span>
        </button>

        {hasItems && (
          <Button
            variant="outline"
            size="icon"
            className="h-10 w-10 flex-shrink-0"
            onClick={() => onSaveAsMeal(meal.mealType)}
            aria-label={t('diary.saveAsMealAria', { meal: title })}
            title={t('diary.saveAsMealTitle')}
          >
            <BookmarkPlus className="h-4 w-4" />
          </Button>
        )}
        <Button
          variant="outline"
          size="icon"
          className="ml-1 h-10 w-10 flex-shrink-0"
          onClick={() => onPrevious(meal.mealType)}
          aria-label={t('diary.prevMealsAria', { meal: title })}
          title={t('diary.prevMealsTitle')}
        >
          <History className="h-4 w-4" />
        </Button>
        <Button
          variant="outline"
          size="icon"
          className="ml-1 h-10 w-10 flex-shrink-0"
          onClick={() => onAdd(meal.mealType)}
          aria-label={t('diary.addFoodAria', { meal: title })}
        >
          <Plus className="h-5 w-5" />
        </Button>
      </div>

      {!collapsed && (
        <div className="px-3 pb-3 sm:px-6">
          {hasItems ? (
            <>
              <div className="divide-y divide-gray-100 border-t border-gray-100">
                {meal.entries.map((entry) => (
                  <FoodRow key={entry.item.id} item={entry.item} onEdit={() => onEdit(entry, meal.mealType)} />
                ))}
              </div>
              <div className="flex flex-wrap gap-x-4 gap-y-1 border-t border-gray-100 pt-2.5 text-xs text-muted-foreground tabular-nums">
                <Dot color={MACRO_COLORS.protein} label={t('macro.protein')} value={cifra(n, 'protein')} />
                <Dot color={MACRO_COLORS.carbs} label={t('macro.carbs')} value={cifra(n, 'carbs')} />
                <Dot color={MACRO_COLORS.fat} label={t('macro.fat')} value={cifra(n, 'fat')} />
                <Dot color={MACRO_COLORS.fiber} label={t('macro.fiber')} value={cifra(n, 'fiber')} />
              </div>
            </>
          ) : (
            <div className="flex flex-wrap gap-2 border-t border-gray-100 pt-3">
              <QuickAction icon={Plus} label={t('diary.addFood')} onClick={() => onAdd(meal.mealType)} />
              <QuickAction icon={ScanLine} label={t('diary.scan')} onClick={() => onAdd(meal.mealType, 'scan')} />
              <QuickAction icon={History} label={t('diary.prevMealsTitle')} onClick={() => onPrevious(meal.mealType)} />
            </div>
          )}
        </div>
      )}
    </section>
  );
});

function Dot({ color, label, value }: { color: string; label: string; value: string }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className="h-2 w-2 rounded-full" style={{ background: color }} />
      {label} <span className="font-medium text-gray-700">{value}g</span>
    </span>
  );
}

function QuickAction({ icon: Icon, label, onClick }: { icon: typeof Plus; label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border border-dashed border-gray-300 px-3 py-1.5 text-sm text-gray-600',
        'transition-colors hover:border-primary hover:text-primary',
      )}
    >
      <Icon className="h-4 w-4" /> {label}
    </button>
  );
}
