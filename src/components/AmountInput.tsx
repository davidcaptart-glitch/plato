import { useEffect, useRef } from 'react';
import { Input } from '@/components/ui/input';
import { round } from '@/lib/format';
import { useI18n } from '@/lib/i18n';
import { cn } from '@/lib/utils';

/**
 * Number input for gram amounts with one-tap presets. Accepts "," as decimal
 * separator and keeps the raw text while typing.
 */
export function AmountInput({
  value, onChange, unit = 'g', presets = [], autoFocus, onSubmit, id,
}: {
  value: string;
  onChange: (value: string) => void;
  unit?: string;
  presets?: Array<{ label: string; value: number }>;
  autoFocus?: boolean;
  onSubmit?: () => void;
  id?: string;
}) {
  const { t } = useI18n();
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (!autoFocus) return;
    const t = setTimeout(() => ref.current?.select(), 50);
    return () => clearTimeout(t);
  }, [autoFocus]);

  const current = parseAmount(value);
  const unique = presets.filter((p, i, all) => p.value > 0 && all.findIndex((q) => q.value === p.value) === i);

  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2">
        <Input
          id={id}
          ref={ref}
          inputMode="decimal"
          enterKeyHint="done"
          value={value}
          onChange={(e) => onChange(e.target.value.replace(/[^\d.,]/g, ''))}
          onKeyDown={(e) => e.key === 'Enter' && onSubmit?.()}
          onFocus={(e) => e.target.select()}
          className="h-12 w-32 text-center text-xl font-semibold tabular-nums"
          aria-label={t('entry.amountAria')}
        />
        <span className="text-lg text-muted-foreground">{unit}</span>
      </div>
      {unique.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {unique.map((p) => (
            <button
              key={`${p.label}-${p.value}`}
              type="button"
              onClick={() => onChange(String(round(p.value, 1)))}
              className={cn(
                'rounded-full border px-3 py-1 text-sm tabular-nums transition-colors',
                current === p.value ? 'border-primary bg-primary/10 text-primary' : 'border-gray-200 text-gray-600 hover:border-gray-400',
              )}
            >
              {p.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export const parseAmount = (text: string) => {
  const n = parseFloat(text.replace(',', '.'));
  return Number.isFinite(n) && n > 0 ? n : 0;
};
