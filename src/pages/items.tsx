import { useDeferredValue, useMemo, useState } from 'react';
import { Package, Plus, Search } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { PageHeader } from '@/components/PageHeader';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { AvisoAlergia } from '@/components/food/AvisoAlergia';
import { FoodForm } from '@/components/food/FoodForm';
import { deleteFood, searchFoods } from '@/data/foods';
import type { FoodItem } from '@/data/types';
import { useFoods, useRecentFoods } from '@/hooks/data';
import { formatPrice } from '@/lib/currency';
import { useI18n } from '@/lib/i18n';
import { background } from '@/lib/notify';
import { cn } from '@/lib/utils';

type Sort = 'recent' | 'name';

export default function ItemsPage() {
  const { t } = useI18n();
  const { foods, ready } = useFoods();
  const { recent } = useRecentFoods();
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState<Sort>('recent');
  const [editing, setEditing] = useState<FoodItem | 'new' | null>(null);
  const [removing, setRemoving] = useState<FoodItem | null>(null);
  const q = useDeferredValue(query.trim());

  const shown = useMemo(() => {
    const order = new Map(recent.map((r, i) => [r.food.barcode, i]));
    const rank = (f: FoodItem) => (order.has(f.barcode) ? 1000 - order.get(f.barcode)! : 0);
    if (q) return searchFoods(foods, q, rank);
    if (sort === 'name') return foods;
    return [...foods].sort((a, b) => rank(b) - rank(a) || a.name.localeCompare(b.name));
  }, [foods, recent, q, sort]);

  const missingPrice = foods.filter((f) => !(f.price.amount > 0 && f.totalWeight > 0)).length;

  return (
    <div>
      <PageHeader icon={Package} title={t('items.title')} action={<Button onClick={() => setEditing('new')}><Plus /> {t('items.new')}</Button>} />

      <div className="mb-3 flex gap-2">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t('items.search', { count: foods.length })}
            className="h-11 bg-white pl-9 text-base"
          />
        </div>
      </div>

      {!q && (
        <div className="mb-3 flex items-center gap-1.5 text-sm">
          {(['recent', 'name'] as Sort[]).map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setSort(s)}
              className={cn('rounded-full px-3 py-1', sort === s ? 'bg-primary text-primary-foreground' : 'bg-white text-gray-700')}
            >
              {s === 'recent' ? t('items.sortRecent') : t('items.sortName')}
            </button>
          ))}
          {missingPrice > 0 && <span className="ml-auto text-xs text-muted-foreground">{t('items.withoutPrice', { count: missingPrice })}</span>}
        </div>
      )}

      {!ready ? (
        <div className="space-y-2">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-16 rounded-xl bg-white/80" />)}</div>
      ) : shown.length === 0 ? (
        <div className="rounded-xl border-2 border-dashed bg-white/60 p-10 text-center text-sm text-muted-foreground">
          {q ? t('items.noMatch', { query: q }) : t('items.empty')}
        </div>
      ) : (
        <div className="divide-y divide-gray-100 overflow-hidden rounded-2xl bg-white shadow-sm">
          {shown.map((food) => {
            const priced = food.price.amount > 0 && food.totalWeight > 0;
            const macroKcal = food.nutritionalInfo.protein * 4 + food.nutritionalInfo.carbs * 4 + food.nutritionalInfo.fat * 9;
            const pPct = macroKcal > 0 ? Math.round(((food.nutritionalInfo.protein * 4) / macroKcal) * 100) : 0;
            return (
              <button
                key={food.barcode}
                type="button"
                onClick={() => setEditing(food)}
                className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-gray-50"
              >
                <span className="min-w-0">
                  <span className="block truncate font-medium">{food.name}</span>
                  <span className="block truncate text-sm text-muted-foreground">
                    {[
                      food.brand,
                      food.totalWeight > 0 && `${food.totalWeight} g`,
                      food.nutritionalInfo.protein > 0 && `${Math.round(food.nutritionalInfo.protein)}g P`,
                      pPct >= 25 && `${pPct}% P`,
                    ].filter(Boolean).join(' · ')}
                  </span>
                  <AvisoAlergia corto alimentos={[food]} />
                </span>
                <span className="whitespace-nowrap text-right text-sm tabular-nums">
                  <span className="block">{Math.round(food.nutritionalInfo.calories)} kcal</span>
                  <span className={cn('block', priced ? 'text-muted-foreground' : 'text-amber-600')}>
                    {priced ? formatPrice(food.price.amount, food.price.currency) : t('items.noPrice')}
                  </span>
                </span>
              </button>
            );
          })}
        </div>
      )}

      {editing && (
        <Dialog open onOpenChange={(o) => !o && setEditing(null)}>
          <DialogContent className="sm:max-w-xl" onOpenAutoFocus={(e) => e.preventDefault()}>
            <DialogHeader className="text-left">
              <DialogTitle>{editing === 'new' ? t('items.new') : t('items.edit')}</DialogTitle>
              <DialogDescription>{t('items.formDesc')}</DialogDescription>
            </DialogHeader>
            <FoodForm
              existing={editing === 'new' ? null : editing}
              onSaved={() => setEditing(null)}
              onCancel={() => setEditing(null)}
              onDelete={(food) => setRemoving(food)}
            />
          </DialogContent>
        </Dialog>
      )}

      <ConfirmDialog
        open={!!removing}
        title={removing ? t('items.deleteTitle', { name: removing.name }) : ''}
        description={t('items.deleteDesc')}
        confirmLabel={t('items.deleteBtn')}
        onClose={() => setRemoving(null)}
        onConfirm={() => {
          if (!removing) return;
          background(deleteFood(removing.barcode), t('items.deleteError'));
          toast.success(t('items.deletedToast', { name: removing.name }));
          setEditing(null);
        }}
      />
    </div>
  );
}
