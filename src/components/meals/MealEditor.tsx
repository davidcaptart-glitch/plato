import { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { MacroPills } from '@/components/diary/MacroPills';
import { AvisoAlergia } from '@/components/food/AvisoAlergia';
import { FoodPicker } from '@/components/food/FoodPicker';
import { mealTotals, saveMeal } from '@/data/meals';
import type { Meal, MealFood } from '@/data/types';
import { useUid } from '@/lib/auth';
import { formatPrice, getDefaultCurrency } from '@/lib/currency';
import { useI18n } from '@/lib/i18n';
import { background } from '@/lib/notify';
import { nutritionFor } from '@/lib/nutrition';
import { round } from '@/lib/format';
import { toast } from 'sonner';

export function MealEditor({ meal, onClose }: { meal: Meal | null; onClose: () => void }) {
  const uid = useUid();
  const { t } = useI18n();
  const [name, setName] = useState(meal?.name ?? '');
  const [description, setDescription] = useState(meal?.description ?? '');
  const [foods, setFoods] = useState<Array<MealFood & { key: string; text: string }>>(() =>
    (meal?.foods ?? []).map((f, i) => ({ ...f, key: `${f.food.barcode}-${i}`, text: String(round(f.quantity, 1)) })),
  );
  const [picking, setPicking] = useState(false);
  const [showErrors, setShowErrors] = useState(false);

  const totals = mealTotals(foods);
  const currency = foods[0]?.food.price.currency ?? getDefaultCurrency();

  const save = () => {
    const valid = foods.filter((f) => f.quantity > 0);
    if (!name.trim() || !valid.length) {
      setShowErrors(true);
      return;
    }
    const input = {
      name,
      description,
      prepTimeMinutes: meal?.prepTimeMinutes,
      foods: valid.map(({ food, quantity }) => ({ food, quantity })),
    };
    background(saveMeal(uid, input, meal?.id), t('diary.saveMealError'));
    toast.success(meal ? t('mealEditor.updatedToast') : t('mealEditor.createdToast'));
    onClose();
  };

  return (
    <>
      <Dialog open onOpenChange={(o) => !o && onClose()}>
        <DialogContent className="sm:max-w-xl" onOpenAutoFocus={(e) => e.preventDefault()}>
          <DialogHeader className="text-left">
            <DialogTitle>{meal ? t('mealEditor.editTitle') : t('mealEditor.newTitle')}</DialogTitle>
            <DialogDescription>{t('mealEditor.desc')}</DialogDescription>
          </DialogHeader>

          <div className="space-y-3">
            <Input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={t('mealEditor.namePlaceholder')}
              className={`h-11 text-base ${showErrors && !name.trim() ? 'border-destructive' : ''}`}
              maxLength={60}
            />
            <Textarea value={description} onChange={(e) => setDescription(e.target.value)} placeholder={t('mealEditor.notesPlaceholder')} rows={2} />
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <h3 className="font-medium">{t('mealEditor.ingredients')}</h3>
              <Button variant="outline" size="sm" onClick={() => setPicking(true)}>
                <Plus /> {t('common.add')}
              </Button>
            </div>
            {foods.length ? (
              <div className="divide-y divide-gray-100 rounded-xl border border-gray-100">
                {foods.map((f, i) => (
                  <div key={f.key} className="flex items-center gap-2 px-3 py-2">
                    <div className="min-w-0 flex-1">
                      <div className="truncate font-medium">{f.food.name}</div>
                      <div className="text-xs text-muted-foreground tabular-nums">
                        {Math.round(nutritionFor(f.food, f.quantity).calories)} kcal
                      </div>
                    </div>
                    <Input
                      inputMode="decimal"
                      value={f.text}
                      onChange={(e) => {
                        const text = e.target.value.replace(/[^\d.,]/g, '');
                        const quantity = parseFloat(text.replace(',', '.')) || 0;
                        setFoods((prev) => prev.map((x, j) => (j === i ? { ...x, text, quantity } : x)));
                      }}
                      className="h-9 w-20 text-right tabular-nums"
                      aria-label={t('mealEditor.amountOfAria', { name: f.food.name })}
                    />
                    <span className="w-4 text-sm text-muted-foreground">{f.food.servingUnit}</span>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-9 w-9 text-muted-foreground hover:text-destructive"
                      onClick={() => setFoods((prev) => prev.filter((_, j) => j !== i))}
                      aria-label={t('mealEditor.removeAria', { name: f.food.name })}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                ))}
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setPicking(true)}
                className={`w-full rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground ${showErrors ? 'border-destructive' : ''}`}
              >
                {t('mealEditor.noIngredients')}
              </button>
            )}
          </div>

          {foods.length > 0 && (
            <div className="flex items-center justify-between rounded-lg bg-gray-50 p-3">
              <MacroPills n={totals.nutrition} fibra size="sm" />
              <span className="whitespace-nowrap text-sm font-medium text-gray-700 tabular-nums">{formatPrice(totals.cost, currency)}</span>
            </div>
          )}

          <AvisoAlergia alimentos={foods.map((f) => f.food)} />

          <div className="flex gap-2">
            <Button variant="outline" className="h-12" onClick={onClose}>{t('common.cancel')}</Button>
            <Button className="h-12 flex-1 text-base" onClick={save}>{meal ? t('mealEditor.saveChanges') : t('mealEditor.createMeal')}</Button>
          </div>
        </DialogContent>
      </Dialog>

      {picking && (
        <FoodPicker
          target={{
            kind: 'select',
            title: t('mealEditor.addIngredient'),
            onSelect: (food, quantity) =>
              setFoods((prev) => [...prev, { food, quantity, text: String(round(quantity, 1)), key: `${food.barcode}-${Date.now()}-${prev.length}` }]),
          }}
          onClose={() => setPicking(false)}
        />
      )}
    </>
  );
}
