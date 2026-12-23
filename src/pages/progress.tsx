import { useMemo, useState } from 'react';
import { BarChart2 } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { PageHeader } from '@/components/PageHeader';
import { Skeleton } from '@/components/ui/skeleton';
import { ChartTooltip } from '@/components/progress/ChartTooltip';
import { CinturaCard } from '@/components/progress/CinturaCard';
import { ContornosCard } from '@/components/progress/ContornosCard';
import { MicrosCard } from '@/components/progress/MicrosCard';
import { AguaResumen } from '@/components/plan/Agua';
import { CosteSemanal } from '@/components/progress/CosteSemanal';
import { RevisionSemanal } from '@/components/plan/AjusteSemanal';
import { SensacionesResumen } from '@/components/plan/Sensaciones';
import { WeightCard } from '@/components/progress/WeightCard';
import type { Entry } from '@/data/types';
import { useRange } from '@/hooks/data';
import { useHoy, useObjetivos } from '@/hooks/plan';
import { addDays, dayStart, todayKey, type DayKey } from '@/lib/dates';
import { currencySymbol, formatPrice, getDefaultCurrency } from '@/lib/currency';
import { dateLocale, useI18n } from '@/lib/i18n';
import { cn } from '@/lib/utils';

const BAR = '#38b2ac';
const RANGES = [7, 30, 90] as const;

interface DayStat {
  day: DayKey;
  kcal: number;
  protein: number;
  carbs: number;
  fat: number;
  fiber: number;
  cost: number;
  items: number;
}

function summarize(entries: Entry[] | undefined, lastDay: DayKey, days: number) {
  const byDay = new Map<DayKey, DayStat>();
  for (let i = days - 1; i >= 0; i--) {
    const day = addDays(lastDay, -i);
    byDay.set(day, { day, kcal: 0, protein: 0, carbs: 0, fat: 0, fiber: 0, cost: 0, items: 0 });
  }
  const foods = new Map<string, { name: string; count: number; cost: number; kcal: number }>();
  for (const { day, item: f } of entries ?? []) {
    const s = byDay.get(day);
    if (!s) continue;
    s.kcal += f.calories;
    s.protein += f.protein;
    s.carbs += f.carbs;
    s.fat += f.fat;
    s.fiber += f.fiber;
    s.cost += f.price;
    s.items += 1;
    const key = f.foodId || f.name;
    const e = foods.get(key) ?? { name: f.name, count: 0, cost: 0, kcal: 0 };
    e.count += 1;
    e.cost += f.price;
    e.kcal += f.calories;
    foods.set(key, e);
  }
  const series = [...byDay.values()];
  // Today is usually still in progress – leave it out of the averages.
  const complete = series.filter((s) => s.items > 0 && s.day !== todayKey());
  const avg = (k: keyof Omit<DayStat, 'day'>) => (complete.length ? complete.reduce((a, s) => a + s[k], 0) / complete.length : 0);
  const topFoods = [...foods.values()].sort((a, b) => b.count - a.count).slice(0, 5);
  const topCost = [...foods.values()].sort((a, b) => b.cost - a.cost).slice(0, 5);
  return {
    series,
    logged: series.filter((s) => s.items > 0).length,
    completeDays: complete.length,
    avg: { kcal: avg('kcal'), protein: avg('protein'), carbs: avg('carbs'), fat: avg('fat'), fiber: avg('fiber'), cost: avg('cost') },
    totalCost: series.reduce((a, s) => a + s.cost, 0),
    topFoods,
    topCost,
    streak: streak(series),
  };
}

function streak(series: DayStat[]) {
  let n = 0;
  for (let i = series.length - 1; i >= 0; i--) {
    if (series[i].items > 0) n++;
    else if (i === series.length - 1) continue; // today not logged yet doesn't break it
    else break;
  }
  return n;
}

export default function ProgressPage() {
  const { lang, t } = useI18n();
  const locale = dateLocale(lang);
  const [days, setDays] = useState<(typeof RANGES)[number]>(7);
  const today = useHoy();
  const { data, ready } = useRange(addDays(today, -(days - 1)), today);
  const s = useMemo(() => summarize(data, today, days), [data, today, days]);
  const pasados = (data ?? []).filter((e) => e.day !== today);
  const sinFibra = pasados.filter((e) => e.item.sinDato?.includes('fiber')).length;
  const objetivos = useObjetivos(useMemo(() => s.series.map((d) => d.day), [s]));
  // El objetivo cambia cada día con la carga: se compara con la media de los días registrados.
  const goal = useMemo(() => {
    const conDatos = s.series.filter((d) => d.items > 0 && d.day !== today).map((d) => d.day);
    const lista = (conDatos.length ? conDatos : s.series.map((d) => d.day)).flatMap((d) => objetivos?.get(d) ?? []);
    const media = (f: (o: (typeof lista)[number]) => number) => (lista.length ? lista.reduce((a, o) => a + f(o), 0) / lista.length : 0);
    return { calories: media((o) => o.kcal), protein: media((o) => o.proteina), carbs: media((o) => o.hidratos), fat: media((o) => o.grasa), fiber: media((o) => o.fibra) };
  }, [objetivos, s, today]);
  // Adherencia: días completos cerca de las calorías (±10 %) y con al menos el 90 % de la proteína.
  const adherencia = useMemo(() => {
    const dias = s.series.filter((d) => d.items > 0 && d.day !== today).flatMap((d) => {
      const o = objetivos?.get(d.day);
      return o ? [{ kcal: Math.abs(d.kcal / o.kcal - 1) <= 0.1, proteina: d.protein >= o.proteina * 0.9 }] : [];
    });
    return { dias: dias.length, kcal: dias.filter((d) => d.kcal).length, proteina: dias.filter((d) => d.proteina).length };
  }, [objetivos, s, today]);
  const currency = data?.[0]?.item.currency ?? getDefaultCurrency();

  return (
    <div className="space-y-4">
      <PageHeader icon={BarChart2} title={t('progress.title')} />

      <RevisionSemanal hoy={today} />

      <div className="flex gap-1.5" role="tablist" aria-label={t('progress.rangeAria')}>
        {RANGES.map((r) => (
          <button
            key={r}
            type="button"
            role="tab"
            aria-selected={days === r}
            onClick={() => setDays(r)}
            className={cn('rounded-full px-4 py-1.5 text-sm', days === r ? 'bg-primary text-primary-foreground' : 'bg-white text-gray-700')}
          >
            {t('progress.days', { n: r })}
          </button>
        ))}
      </div>

      {!ready ? (
        <Skeleton className="h-72 rounded-xl bg-white/80" />
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Stat label={t('progress.avgCalories')} value={Math.round(s.avg.kcal)} unit="kcal" sub={t('progress.goalSub', { n: Math.round(goal.calories) })} />
            <Stat label={t('progress.avgProtein')} value={Math.round(s.avg.protein)} unit="g" sub={t('progress.goalSub', { n: `${Math.round(goal.protein)} g` })} />
            <Stat label={t('progress.avgCost')} value={s.avg.cost.toFixed(2).replace('.', ',')} unit={currencySymbol(currency)} sub={t('progress.totalSub', { price: formatPrice(s.totalCost, currency) })} />
            <Stat label={t('progress.daysLogged')} value={s.logged} unit={`/ ${days}`} sub={s.streak > 1 ? t('progress.streak', { n: s.streak }) : undefined} />
          </div>

          <section className="rounded-2xl bg-white p-4 shadow-sm">
            <h2 className="text-lg font-semibold">{t('progress.kcalPerDay')}</h2>
            <p className="mb-2 text-sm text-muted-foreground">{t('progress.dashedGoal', { kcal: Math.round(goal.calories) })}</p>
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={s.series} margin={{ top: 8, right: 4, bottom: 0, left: 0 }} barCategoryGap={days > 30 ? 1 : 2}>
                  <CartesianGrid vertical={false} stroke="#eef0f2" />
                  <XAxis
                    dataKey="day"
                    tickFormatter={(d: DayKey) =>
                      days === 7
                        ? dayStart(d).toLocaleDateString(locale, { weekday: 'short' })
                        : dayStart(d).toLocaleDateString(locale, { day: 'numeric', month: 'numeric' })
                    }
                    tick={{ fontSize: 11, fill: '#6b7280' }}
                    axisLine={false}
                    tickLine={false}
                    minTickGap={12}
                  />
                  <YAxis tick={{ fontSize: 11, fill: '#6b7280' }} axisLine={false} tickLine={false} width={40} />
                  <Tooltip
                    cursor={{ fill: 'rgba(0,0,0,0.04)' }}
                    content={({ active, payload }) => {
                      const d = payload?.[0]?.payload as DayStat | undefined;
                      if (!active || !d) return null;
                      const diff = Math.round(d.kcal - (objetivos?.get(d.day)?.kcal ?? goal.calories));
                      return (
                        <ChartTooltip
                          title={dayStart(d.day).toLocaleDateString(locale, { weekday: 'long', day: 'numeric', month: 'short' })}
                          rows={
                            d.items
                              ? [
                                  { label: t('macro.calories'), value: `${Math.round(d.kcal)} kcal`, color: BAR },
                                  { label: t('progress.vsGoal'), value: `${diff > 0 ? '+' : ''}${diff} kcal` },
                                  { label: t('macro.protein'), value: `${Math.round(d.protein)} g` },
                                  { label: t('macro.cost'), value: formatPrice(d.cost, currency) },
                                ]
                              : [{ label: t('progress.nothingLogged'), value: '' }]
                          }
                        />
                      );
                    }}
                  />
                  <ReferenceLine y={goal.calories} stroke="#6b7280" strokeDasharray="4 4" ifOverflow="extendDomain" />
                  <Bar dataKey="kcal" fill={BAR} radius={[4, 4, 0, 0]} maxBarSize={36} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </section>

          {s.completeDays > 0 && (
            <section className="rounded-2xl bg-white p-4 shadow-sm">
              <h2 className="mb-3 text-lg font-semibold">{t('progress.avgVsGoal')}</h2>
              <div className="space-y-2.5">
                {([
                  [t('macro.protein'), s.avg.protein, goal.protein, '#63d370'],
                  [t('macro.carbs'), s.avg.carbs, goal.carbs, '#58a5f8'],
                  [t('macro.fat'), s.avg.fat, goal.fat, '#ff8c42'],
                  [t('macro.fiber'), s.avg.fiber, goal.fiber, '#a855f7'],
                ] as const).map(([label, value, target, color]) => (
                  <div key={label} className="flex items-center gap-3 text-sm">
                    <span className="w-16 truncate text-muted-foreground">{label}</span>
                    <div className="h-2 flex-1 overflow-hidden rounded-full bg-gray-100">
                      <div className="h-full rounded-full" style={{ width: `${Math.min(100, target > 0 ? (value / target) * 100 : 0)}%`, background: color }} />
                    </div>
                    <span className="w-24 text-right tabular-nums">
                      {Math.round(value)} / {Math.round(target)} g
                    </span>
                  </div>
                ))}
              </div>
              <dl className="mt-4 space-y-1.5 border-t border-gray-100 pt-3 text-sm">
                {([['Días cerca de tus calorías (±10 %)', adherencia.kcal], ['Días con la proteína cumplida', adherencia.proteina]] as const).map(([nombre, v]) => (
                  <div key={nombre} className="flex justify-between gap-3">
                    <dt>{nombre}</dt>
                    <dd className="flex-none font-semibold tabular-nums">{v} de {adherencia.dias}</dd>
                  </div>
                ))}
              </dl>
              {sinFibra > 0 && (
                <p className="mt-3 text-xs text-muted-foreground">
                  A {sinFibra} de {pasados.length} alimentos les falta el dato de fibra: la media real puede ser mayor.
                </p>
              )}
              <p className="mt-3 text-xs text-muted-foreground">
                {t('progress.basedOnDays', { n: s.completeDays, dayWord: s.completeDays === 1 ? t('progress.daySingular') : t('progress.dayPlural') })}
              </p>
            </section>
          )}

          {s.completeDays > 0 && <MicrosCard registros={data ?? []} hoy={today} />}

          {s.topFoods.length > 0 && (
            <div className="grid gap-4 md:grid-cols-2">
              <TopList title={t('progress.mostEaten')} rows={s.topFoods.map((f) => ({ name: f.name, value: `${f.count}×` }))} />
              <TopList title={t('progress.whereMoneyGoes')} rows={s.topCost.map((f) => ({ name: f.name, value: formatPrice(f.cost, currency) }))} />
            </div>
          )}
        </>
      )}

      <WeightCard />
      <CinturaCard hoy={today} />
      <ContornosCard hoy={today} />
      <AguaResumen dias={s.series.map((d) => d.day)} hoy={today} />
      <CosteSemanal hoy={today} />
      <SensacionesResumen dias={s.series.map((d) => d.day)} />
    </div>
  );
}

function Stat({ label, value, unit, sub }: { label: string; value: string | number; unit: string; sub?: string }) {
  return (
    <div className="rounded-2xl bg-white p-3 shadow-sm">
      <div className="text-xs font-medium text-muted-foreground">{label}</div>
      <div className="mt-0.5 text-2xl font-bold tabular-nums">
        {value} <span className="text-sm font-normal text-muted-foreground">{unit}</span>
      </div>
      {sub && <div className="text-xs text-muted-foreground">{sub}</div>}
    </div>
  );
}

function TopList({ title, rows }: { title: string; rows: Array<{ name: string; value: string }> }) {
  return (
    <section className="rounded-2xl bg-white p-4 shadow-sm">
      <h2 className="mb-2 text-lg font-semibold">{title}</h2>
      <ol className="space-y-1.5 text-sm">
        {rows.map((r, i) => (
          <li key={r.name + i} className="flex justify-between gap-3">
            <span className="truncate"><span className="mr-2 text-muted-foreground">{i + 1}.</span>{r.name}</span>
            <span className="whitespace-nowrap font-medium tabular-nums">{r.value}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}
