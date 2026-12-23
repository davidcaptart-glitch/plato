import { useEffect, useState } from 'react';
import { Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { AmountInput, parseAmount } from '@/components/AmountInput';
import { AvisoAlergia } from '@/components/food/AvisoAlergia';
import { MEAL_TYPES, type MealType } from '@/data/types';
import type { MealEntry } from '@/hooks/data';
import { rescaleItem } from '@/lib/nutrition';
import { formatPrice } from '@/lib/currency';
import { round } from '@/lib/format';
import { mealLabel, useI18n } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import { MacroPills } from './MacroPills';

export function EntryEditor({
  entry, mealType, onClose, onSave, onMove, onDelete,
}: {
  entry: MealEntry | null;
  mealType: MealType;
  onClose: () => void;
  onSave: (entry: MealEntry, grams: number) => void;
  onMove: (entry: MealEntry, to: MealType) => void;
  onDelete: (entry: MealEntry) => void;
}) {
  const { lang, t } = useI18n();
  const [amount, setAmount] = useState('');
  useEffect(() => {
    if (entry) setAmount(String(round(entry.item.servingSize, 1)));
  }, [entry]);

  if (!entry) return null;
  const { item } = entry;
  const grams = parseAmount(amount);
  const preview = rescaleItem(item, grams);
  const save = () => {
    if (grams > 0) onSave(entry, grams);
    onClose();
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent onOpenAutoFocus={(e) => e.preventDefault()}>
        <DialogHeader className="pr-8 text-left">
          <DialogTitle className="text-xl leading-snug">{item.name}</DialogTitle>
          <DialogDescription>{t('entry.desc')}</DialogDescription>
        </DialogHeader>

        <AmountInput
          value={amount}
          onChange={setAmount}
          unit={item.servingUnit}
          onSubmit={save}
          presets={[
            { label: '½', value: round(item.servingSize / 2, 1) },
            { label: '−10', value: Math.max(1, round(item.servingSize - 10, 1)) },
            { label: '+10', value: round(item.servingSize + 10, 1) },
            { label: '×2', value: round(item.servingSize * 2, 1) },
          ]}
        />

        <div className="flex items-center justify-between rounded-lg bg-gray-50 p-3">
          <MacroPills n={preview} />
          <span className="whitespace-nowrap text-sm font-medium text-gray-700 tabular-nums">
            {formatPrice(preview.price, item.currency)}
          </span>
        </div>

        <AvisoAlergia alimentos={[{ barcode: item.foodId, alergenos: item.alergenos }]} />

        <div>
          <p className="mb-1.5 text-sm font-medium text-muted-foreground">{t('entry.mealLabel')}</p>
          <div className="grid grid-cols-4 gap-1.5">
            {MEAL_TYPES.map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => {
                  if (m === mealType) return;
                  onMove({ ...entry, item: grams > 0 ? rescaleItem(item, grams) : item }, m);
                  onClose();
                }}
                className={cn(
                  'rounded-md border px-1 py-2 text-sm transition-colors',
                  m === mealType ? 'border-primary bg-primary/10 font-medium text-primary' : 'hover:bg-gray-50',
                )}
              >
                {mealLabel(m, lang)}
              </button>
            ))}
          </div>
        </div>

        <div className="flex gap-2 pt-1">
          <Button
            variant="outline"
            className="h-12 text-destructive hover:text-destructive"
            onClick={() => {
              onDelete(entry);
              onClose();
            }}
          >
            <Trash2 /> {t('common.delete')}
          </Button>
          <Button className="h-12 flex-1 text-base" onClick={save} disabled={grams <= 0}>
            {t('common.save')}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
