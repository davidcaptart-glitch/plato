import { memo } from 'react';
import type { FoodLogItem } from '@/data/types';
import { formatPrice } from '@/lib/currency';
import { round } from '@/lib/format';
import { AvisoAlergia } from '@/components/food/AvisoAlergia';
import { useI18n } from '@/lib/i18n';
import { MacroPills, NeutralPill } from './MacroPills';

export const FoodRow = memo(function FoodRow({ item, onEdit }: { item: FoodLogItem; onEdit: () => void }) {
  const { t } = useI18n();
  return (
    <div className="py-2.5">
      <button
        type="button"
        onClick={onEdit}
        aria-label={t('diary.editItemAria', { name: item.name })}
        className="block w-full rounded-md text-left transition-colors active:bg-gray-50"
      >
        <div className="mb-1.5 text-[17px] font-medium leading-snug text-gray-900">{item.name}</div>
        <AvisoAlergia corto alimentos={[{ barcode: item.foodId, alergenos: item.alergenos }]} className="mb-1.5" />
        <div className="flex flex-wrap items-center gap-1">
          <MacroPills n={item} size="sm" />
          <span className="ml-auto flex flex-nowrap items-center gap-1">
            <NeutralPill title={t('diary.servingWeight')}>{`${round(item.servingSize, 1)} ${item.servingUnit}`}</NeutralPill>
            <NeutralPill title={t('diary.portionCost')}>{formatPrice(item.price, item.currency)}</NeutralPill>
          </span>
        </div>
      </button>
    </div>
  );
});
