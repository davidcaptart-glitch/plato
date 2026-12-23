import { useCallback, useState } from 'react';
import { Package, UtensilsCrossed } from 'lucide-react';
import { Link } from 'wouter';
import { ResumenDia } from '@/components/plan/ResumenDia';
import { DateNavigation } from '@/components/diary/DateNavigation';
import { EntryEditor } from '@/components/diary/EntryEditor';
import { MealSection } from '@/components/diary/MealSection';
import { RepetirAyer } from '@/components/diary/RepetirAyer';
import { SaveMealDialog } from '@/components/diary/SaveMealDialog';
import { FoodPicker } from '@/components/food/FoodPicker';
import { PreviousMealsDialog } from '@/components/diary/PreviousMeals';
import { Skeleton } from '@/components/ui/skeleton';
import { MEAL_TYPES, type MealType } from '@/data/types';
import { useDay, type MealEntry } from '@/hooks/data';
import { useObjetivo } from '@/hooks/plan';
import { useDiaryActions } from '@/hooks/useDiaryActions';
import { setSelectedDay, useSelectedDay } from '@/hooks/useSelectedDay';
import { addDays, daysBetween, formatDayShort, weekdayShort } from '@/lib/dates';
import { mealLabel, useI18n } from '@/lib/i18n';
import { useSwipe } from '@/lib/useSwipe';

export default function DiaryPage() {
  const { lang, t } = useI18n();
  const day = useSelectedDay();
  const { view, ready } = useDay(day);
  const objetivo = useObjetivo(day);
  const actions = useDiaryActions();

  const [picker, setPicker] = useState<{ mealType: MealType; mode: 'search' | 'scan' } | null>(null);
  const [editing, setEditing] = useState<{ entry: MealEntry; mealType: MealType } | null>(null);
  const [saving, setSaving] = useState<MealType | null>(null);
  const [previous, setPrevious] = useState<MealType | null>(null);

  const swipe = useSwipe((dir) => setSelectedDay(addDays(day, dir === 'left' ? 1 : -1)));

  // Stable callbacks keep the memoized meal sections from re-rendering.
  const onAdd = useCallback((mealType: MealType, mode: 'search' | 'scan' = 'search') => setPicker({ mealType, mode }), []);
  const onEdit = useCallback((entry: MealEntry, mealType: MealType) => setEditing({ entry, mealType }), []);

  return (
    <div {...swipe} className="min-h-full">
      <div className="mb-3 grid grid-cols-2 gap-2">
        {[['/meals', UtensilsCrossed, t('meals.title')] as const, ['/food', Package, t('items.title')] as const].map(([href, Icono, texto]) => (
          <Link key={href} href={href} className="flex h-11 items-center justify-center gap-2 rounded-xl bg-white text-sm font-medium shadow-sm">
            <Icono className="h-4 w-4 text-primary" /> {texto}
          </Link>
        ))}
      </div>

      <DateNavigation day={day} onChange={setSelectedDay} />

      {ready && objetivo ? (
        <section className="mb-4 rounded-2xl bg-white p-4 shadow-sm" aria-label="Resumen del día">
          <ResumenDia objetivo={objetivo} comido={view.nutrition} />
        </section>
      ) : (
        <Skeleton className="mb-4 h-[180px] rounded-2xl bg-white/70" />
      )}

      <RepetirAyer dia={day} className="mb-4 h-11 w-full bg-white" />

      <div className="space-y-4">
        {MEAL_TYPES.map((mealType) =>
          ready ? (
            <MealSection
              key={mealType}
              day={day}
              meal={view.meals[mealType]}
              onAdd={onAdd}
              onEdit={onEdit}
              onSaveAsMeal={setSaving}
              onPrevious={setPrevious}
            />
          ) : (
            <Skeleton key={mealType} className="h-[68px] rounded-xl bg-white/80" />
          ),
        )}
      </div>

      {picker && (
        <FoodPicker
          target={{ kind: 'diary', day, mealType: picker.mealType }}
          initialMode={picker.mode}
          onClose={() => setPicker(null)}
        />
      )}

      <EntryEditor
        entry={editing?.entry ?? null}
        mealType={editing?.mealType ?? 'snack'}
        onClose={() => setEditing(null)}
        onSave={actions.setAmount}
        onMove={actions.move}
        onDelete={(entry) => actions.remove(entry)}
      />

      {previous && (
        <PreviousMealsDialog
          day={day}
          mealType={previous}
          onClose={() => setPrevious(null)}
          onPick={(meal) => {
            const ago = daysBetween(meal.day, day);
            const label = ago === 1 ? t('date.yesterday').toLowerCase() : ago < 7 ? weekdayShort(meal.day, lang) : formatDayShort(meal.day);
            actions.addPastMeal(day, previous, meal.entries, label);
            setPrevious(null);
          }}
        />
      )}

      <SaveMealDialog
        open={saving !== null}
        defaultName={saving ? `${mealLabel(saving, lang)} ${formatDayShort(day)}` : ''}
        itemCount={saving ? view.meals[saving].entries.length : 0}
        onClose={() => setSaving(null)}
        onSave={(name) => saving && actions.saveAsMeal(name, view.meals[saving].entries)}
      />
    </div>
  );
}
