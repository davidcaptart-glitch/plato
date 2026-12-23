import { useMemo } from 'react';
import { toast } from 'sonner';
import { useUid } from '@/lib/auth';
import type { DayKey } from '@/lib/dates';
import { mealLabel, useI18n } from '@/lib/i18n';
import { peekLive } from '@/lib/liveStore';
import { foodFromLogItem, makeLogItem, newId, rescaleItem } from '@/lib/nutrition';
import { reportError } from '@/lib/notify';
import { deleteEntries, saveEntries } from '@/data/entries';
import { foodsLiveKey } from '@/data/foods';
import { saveMeal } from '@/data/meals';
import { markRecent } from '@/data/recentFoods';
import type { Entry, FoodItem, LoggedItem, Meal, MealType } from '@/data/types';

/** All diary mutations, with feedback and undo. Nothing here blocks the UI. */
export function useDiaryActions() {
  const uid = useUid();
  const { lang, t } = useI18n();

  return useMemo(() => {
    const toEntries = (day: DayKey, mealType: MealType, items: LoggedItem[]): Entry[] => {
      const now = Date.now();
      return items.map((item, i) => ({ id: item.id, day, mealType, position: now + i, createdAt: now + i, item }));
    };

    const add = (day: DayKey, mealType: MealType, items: LoggedItem[], message: string) => {
      const entries = toEntries(day, mealType, items);
      saveEntries(uid, entries);
      toast.success(message, {
        duration: 4000,
        action: { label: t('common.undo'), onClick: () => deleteEntries(uid, day, entries.map((e) => e.id)) },
      });
    };

    return {
      addFood(day: DayKey, mealType: MealType, food: FoodItem, grams: number) {
        markRecent(uid, food, grams);
        add(day, mealType, [makeLogItem(food, grams)], t('diary.toastAdded', { name: food.name, meal: mealLabel(mealType, lang) }));
      },

      /** Varios alimentos de una vez, con un solo «Deshacer». */
      addFoods(day: DayKey, mealType: MealType, items: Array<{ food: FoodItem; grams: number }>) {
        items.forEach(({ food, grams }) => markRecent(uid, food, grams));
        const n = items.length;
        add(day, mealType, items.map(({ food, grams }) => makeLogItem(food, grams)), `${n} ${n === 1 ? 'alimento añadido' : 'alimentos añadidos'} a ${mealLabel(mealType, lang)}`);
      },

      addMeal(day: DayKey, mealType: MealType, meal: Meal) {
        if (!meal.foods.length) return void toast.error(t('diary.toastEmptyMeal', { name: meal.name }));
        add(
          day,
          mealType,
          meal.foods.map(({ food, quantity }) => makeLogItem(food, quantity)),
          t('diary.toastAdded', { name: meal.name, meal: mealLabel(mealType, lang) }),
        );
      },

      /** Un plato ya calculado, por ejemplo del menú de Táper. */
      addDish(day: DayKey, mealType: MealType, item: LoggedItem) {
        add(day, mealType, [item], t('diary.toastAdded', { name: item.name, meal: mealLabel(mealType, lang) }));
      },

      /** Add a complete meal eaten on another day (fresh ids, same amounts). */
      addPastMeal(day: DayKey, mealType: MealType, entries: Entry[], label: string) {
        add(
          day,
          mealType,
          entries.map((e) => ({ ...e.item, id: newId() })),
          t('diary.toastPastMeal', {
            count: entries.length,
            items: entries.length === 1 ? t('meals.itemSingular') : t('meals.itemPlural'),
            label,
            meal: mealLabel(mealType, lang),
          }),
        );
      },

      /** Copia comidas de otro día, cada una en su sitio. */
      repeatDay(day: DayKey, source: Entry[]) {
        const now = Date.now();
        const copies = source.map((e, i): Entry => {
          const id = newId();
          return { id, day, mealType: e.mealType, position: now + i, createdAt: now + i, item: { ...e.item, id } };
        });
        saveEntries(uid, copies);
        toast.success(copies.length === 1 ? '1 alimento copiado' : `${copies.length} alimentos copiados`, {
          duration: 4000,
          action: { label: t('common.undo'), onClick: () => deleteEntries(uid, day, copies.map((e) => e.id)) },
        });
      },

      setAmount(entry: Entry, grams: number) {
        if (grams === entry.item.servingSize) return;
        saveEntries(uid, [{ ...entry, item: rescaleItem(entry.item, grams) }]);
      },

      move(entry: Entry, to: MealType) {
        saveEntries(uid, [{ ...entry, mealType: to, position: Date.now() }]);
        toast.success(t('diary.toastMoved', { meal: mealLabel(to, lang) }), { duration: 2000 });
      },

      remove(entry: Entry) {
        deleteEntries(uid, entry.day, [entry.id]);
        toast(t('diary.toastRemoved', { name: entry.item.name }), {
          action: { label: t('common.undo'), onClick: () => saveEntries(uid, [entry]) },
        });
      },

      /** Save the current entries of a meal as a reusable meal. */
      saveAsMeal(name: string, entries: Entry[]) {
        const catalog = new Map((peekLive<FoodItem[]>(foodsLiveKey) ?? []).map((f) => [f.barcode, f]));
        const foods = entries.map(({ item }) => ({
          food: foodFromLogItem(item, catalog.get(item.foodId)),
          quantity: item.servingSize,
        }));
        saveMeal(uid, { name, foods }).catch((e) => reportError(e, t('diary.saveMealError')));
        toast.success(t('diary.toastSaved', { name }));
      },
    };
  }, [uid, lang, t]);
}
