import { useMemo, useState } from 'react';
import { CalendarPlus, ChevronDown, Copy, MoreVertical, Pencil, Plus, Search, Trash2, UtensilsCrossed } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { PageHeader } from '@/components/PageHeader';
import { MacroPills } from '@/components/diary/MacroPills';
import { AvisoAlergia } from '@/components/food/AvisoAlergia';
import { MealEditor } from '@/components/meals/MealEditor';
import { deleteMeal, saveMeal } from '@/data/meals';
import { fold } from '@/data/foods';
import { MEAL_TYPES, mealForTime, type Meal, type MealType } from '@/data/types';
import { useMeals } from '@/hooks/data';
import { useDiaryActions } from '@/hooks/useDiaryActions';
import { useSelectedDay } from '@/hooks/useSelectedDay';
import { useUid } from '@/lib/auth';
import { currencySymbol, formatPrice } from '@/lib/currency';
import { formatDayShort, relativeDayLabel } from '@/lib/dates';
import { mealLabel, useI18n } from '@/lib/i18n';
import { background } from '@/lib/notify';
import { nutritionFor } from '@/lib/nutrition';
import { round } from '@/lib/format';
import { cn } from '@/lib/utils';

export default function MealsPage() {
  const uid = useUid();
  const { t } = useI18n();
  const { meals, ready } = useMeals();
  const [query, setQuery] = useState('');
  const [editing, setEditing] = useState<Meal | 'new' | null>(null);
  const [adding, setAdding] = useState<Meal | null>(null);
  const [deleting, setDeleting] = useState<Meal | null>(null);

  const shown = useMemo(() => {
    const q = fold(query.trim());
    return q ? meals.filter((m) => fold(`${m.name} ${m.description}`).includes(q)) : meals;
  }, [meals, query]);

  return (
    <div>
      <PageHeader
        icon={UtensilsCrossed}
        title={t('meals.title')}
        action={<Button onClick={() => setEditing('new')}><Plus /> {t('meals.new')}</Button>}
      />

      {meals.length > 5 && (
        <div className="relative mb-4">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t('meals.search')} className="h-11 bg-white pl-9" />
        </div>
      )}

      {!ready ? (
        <div className="space-y-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-28 rounded-xl bg-white/80" />)}</div>
      ) : meals.length === 0 ? (
        <div className="rounded-xl border-2 border-dashed bg-white/60 p-10 text-center">
          <UtensilsCrossed className="mx-auto mb-3 h-10 w-10 text-gray-300" />
          <p className="mb-1 font-medium">{t('meals.emptyTitle')}</p>
          <p className="mb-4 text-sm text-muted-foreground">{t('meals.emptyText')}</p>
          <Button onClick={() => setEditing('new')}><Plus /> {t('meals.createFirst')}</Button>
        </div>
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {shown.map((meal) => (
            <MealCard
              key={meal.id}
              meal={meal}
              onAdd={() => setAdding(meal)}
              onEdit={() => setEditing(meal)}
              onDuplicate={() => {
                background(
                  saveMeal(uid, {
                    name: `${meal.name} (copia)`,
                    description: meal.description,
                    prepTimeMinutes: meal.prepTimeMinutes,
                    foods: meal.foods,
                  }),
                  t('meals.duplicateError'),
                );
                toast.success(t('meals.duplicated', { name: meal.name }));
              }}
              onDelete={() => setDeleting(meal)}
            />
          ))}
        </div>
      )}

      {editing && <MealEditor meal={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
      {adding && <AddToDiaryDialog meal={adding} onClose={() => setAdding(null)} />}
      <ConfirmDialog
        open={deleting !== null}
        title={deleting ? t('meals.deleteTitle', { name: deleting.name }) : ''}
        description={t('meals.deleteDesc')}
        onConfirm={() => deleting && background(deleteMeal(uid, deleting.id), t('meals.deleteError'))}
        onClose={() => setDeleting(null)}
      />
    </div>
  );
}

function MealCard({
  meal, onAdd, onEdit, onDuplicate, onDelete,
}: {
  meal: Meal; onAdd: () => void; onEdit: () => void; onDuplicate: () => void; onDelete: () => void;
}) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const n = meal.totalNutrition;
  const macroKcal = n.protein * 4 + n.carbs * 4 + n.fat * 9;
  const proteinPct = macroKcal > 0 ? Math.round(((n.protein * 4) / macroKcal) * 100) : 0;
  const proteinPerCost = meal.totalCost.amount > 0 ? Math.round(n.protein / meal.totalCost.amount) : 0;
  const canEdit = meal.isOwner !== false;

  return (
    <div className="min-w-0 overflow-hidden rounded-2xl bg-white px-4 pb-3 pt-3.5 shadow-sm">
      <div className="mb-1.5 flex items-start gap-2">
        <button type="button" className="min-w-0 flex-1 text-left" onClick={() => setOpen(!open)} aria-expanded={open}>
          <div className="flex flex-wrap items-center gap-1.5">
            <h3 className="text-[17px] font-semibold leading-snug text-gray-900">{meal.name}</h3>
          </div>
        </button>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon" className="-mr-2 h-8 w-9" aria-label={t('meals.moreActions')}>
              <MoreVertical className="h-4 w-4" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            {canEdit && <DropdownMenuItem onClick={onEdit}><Pencil className="mr-2 h-4 w-4" /> {t('common.edit')}</DropdownMenuItem>}
            <DropdownMenuItem onClick={onDuplicate}><Copy className="mr-2 h-4 w-4" /> {t('common.duplicate')}</DropdownMenuItem>
            {canEdit && (
              <DropdownMenuItem onClick={onDelete} className="text-destructive focus:text-destructive">
                <Trash2 className="mr-2 h-4 w-4" /> {t('common.delete')}
              </DropdownMenuItem>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      <AvisoAlergia corto alimentos={meal.foods.map((f) => f.food)} className="mb-1.5" />
      <div className="flex items-center justify-between gap-2">
        <MacroPills n={n} fibra size="sm" />
        <span className="whitespace-nowrap text-sm font-medium text-gray-700 tabular-nums">
          {formatPrice(meal.totalCost.amount, meal.totalCost.currency)}
        </span>
      </div>

      {open && (
        <div className="mt-2.5 space-y-2">
          {meal.description && <p className="text-sm text-muted-foreground">{meal.description}</p>}
          <ul className="divide-y divide-gray-200/70 rounded-lg bg-[#f7f9f8] px-3 text-[13px]">
            {meal.foods.map(({ food, quantity }, i) => (
              <li key={i} className="flex min-w-0 justify-between gap-2 py-2">
                <span className="min-w-0 flex-1 truncate">{food.name}</span>
                <span className="whitespace-nowrap text-muted-foreground tabular-nums">
                  {round(quantity, 1)} {food.servingUnit} · {Math.round(nutritionFor(food, quantity).calories)} kcal
                </span>
              </li>
            ))}
            {proteinPerCost > 0 && (
              <li className="flex justify-between gap-2 py-2 text-emerald-800">
                <span>{t('meals.proteinPerCurrency', { symbol: currencySymbol(meal.totalCost.currency) })}</span>
                <span className="font-semibold tabular-nums">{proteinPerCost} g</span>
              </li>
            )}
            {proteinPct > 0 && (
              <li className="flex justify-between gap-2 py-2 text-emerald-800">
                <span>{t('meals.kcalFromProtein')}</span>
                <span className="font-semibold tabular-nums">{proteinPct}%</span>
              </li>
            )}
          </ul>
        </div>
      )}

      <div className="mt-2.5 flex items-center gap-2">
        <button type="button" onClick={() => setOpen(!open)} className="flex min-h-9 items-center gap-1 text-sm text-muted-foreground">
          {meal.foods.length} {meal.foods.length === 1 ? t('meals.itemSingular') : t('meals.itemPlural')}
          <ChevronDown className={cn('h-4 w-4 transition-transform', open && 'rotate-180')} />
        </button>
        <Button className="ml-auto" size="sm" onClick={onAdd}>
          <CalendarPlus /> {t('meals.addToDiary')}
        </Button>
      </div>
    </div>
  );
}

function AddToDiaryDialog({ meal, onClose }: { meal: Meal; onClose: () => void }) {
  const { lang, t } = useI18n();
  const day = useSelectedDay();
  const actions = useDiaryActions();
  const [mealType, setMealType] = useState<MealType>(mealForTime());
  const dayLabel = relativeDayLabel(day, undefined, lang) ?? formatDayShort(day);

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader className="text-left">
          <DialogTitle>{t('meals.addDialogTitle', { name: meal.name })}</DialogTitle>
          <DialogDescription>{t('meals.addDialogDesc', { day: dayLabel })}</DialogDescription>
        </DialogHeader>
        <div className="grid grid-cols-2 gap-2">
          {MEAL_TYPES.map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setMealType(m)}
              className={cn(
                'rounded-lg border px-3 py-3 text-base transition-colors',
                m === mealType ? 'border-primary bg-primary/10 font-medium text-primary' : 'hover:bg-gray-50',
              )}
            >
              {mealLabel(m, lang)}
            </button>
          ))}
        </div>
        <Button
          className="h-12 text-base"
          onClick={() => {
            actions.addMeal(day, mealType, meal);
            onClose();
          }}
        >
          {t('meals.addToMealBtn', { meal: mealLabel(mealType, lang) })}
        </Button>
      </DialogContent>
    </Dialog>
  );
}
