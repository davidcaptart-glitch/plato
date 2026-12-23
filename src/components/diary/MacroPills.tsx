import type { NutritionalInfo } from '@/data/types';
import { useI18n } from '@/lib/i18n';
import { cifra } from '@/lib/nutrition';
import { cn } from '@/lib/utils';

export const MACRO_COLORS = {
  protein: '#63d370',
  carbs: '#58a5f8',
  fat: '#ff8c42',
  fiber: '#a855f7',
} as const;

const pill = 'rounded px-2 py-0.5 text-sm font-medium leading-6 tabular-nums';
const shadow = { textShadow: '0 1px 2px rgba(0,0,0,0.25)' };

/** Neutral soft-gray pill for weight, price, and metadata alongside MacroPills. */
export function NeutralPill({ children, className, title }: { children: string; className?: string; title?: string }) {
  return (
    <span
      title={title}
      className={cn(
        'inline-block whitespace-nowrap rounded bg-[#f1f3f2] px-1.5 py-0.5 text-[13px] font-medium leading-6 text-[#44504a] tabular-nums',
        className,
      )}
    >
      {children}
    </span>
  );
}

/** "455 kcal [28g] [64g] [8g] ([15g])" – the compact macro row used across the app. «≥» y «?» = faltan datos. */
export function MacroPills({
  n, fibra, className, size = 'md',
}: {
  n: NutritionalInfo;
  /** Enseña también la fibra. */
  fibra?: boolean;
  className?: string;
  size?: 'sm' | 'md';
}) {
  const { t } = useI18n();
  const s = size === 'sm' ? 'text-[13px] px-1.5 leading-6' : '';
  return (
    <div className={cn('flex flex-wrap items-center', size === 'sm' ? 'gap-1' : 'gap-1.5', className)}>
      <span className={cn(pill, s, 'whitespace-nowrap border border-gray-300 bg-gray-50 text-gray-700')}>
        {cifra(n, 'calories')} kcal
      </span>
      <span className={cn(pill, s, 'whitespace-nowrap text-white')} style={{ background: MACRO_COLORS.protein, ...shadow }} title={t('macro.protein')}>
        {cifra(n, 'protein')}g
      </span>
      <span className={cn(pill, s, 'whitespace-nowrap text-white')} style={{ background: MACRO_COLORS.carbs, ...shadow }} title={t('macro.carbs')}>
        {cifra(n, 'carbs')}g
      </span>
      <span className={cn(pill, s, 'whitespace-nowrap text-white')} style={{ background: MACRO_COLORS.fat, ...shadow }} title={t('macro.fat')}>
        {cifra(n, 'fat')}g
      </span>
      {fibra && (
        <span className={cn(pill, s, 'whitespace-nowrap text-white')} style={{ background: MACRO_COLORS.fiber, ...shadow }} title={t('macro.fiber')}>
          {cifra(n, 'fiber')}g
        </span>
      )}
    </div>
  );
}
