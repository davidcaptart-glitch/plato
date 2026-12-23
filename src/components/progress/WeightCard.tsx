import { useMemo, useState } from 'react';
import { Plus, Scale, Trash2 } from 'lucide-react';
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { addWeight, deleteWeight } from '@/data/weight';
import { useWeights } from '@/hooks/data';
import { usePlan } from '@/hooks/plan';
import { useUid } from '@/lib/auth';
import { dateLocale, useI18n } from '@/lib/i18n';
import { background } from '@/lib/notify';
import { num } from '@/lib/nutrition';
import { round } from '@/lib/format';
import { ChartTooltip } from './ChartTooltip';

const coma = (n: number) => String(n).replace('.', ',');
const LINE = '#2c7a7b';

export function WeightCard() {
  const { lang, t } = useI18n();
  const locale = dateLocale(lang);
  const uid = useUid();
  const { logs } = useWeights(90);
  const { plan } = usePlan();
  const [adding, setAdding] = useState(false);
  const current = logs[0]?.weight;
  const target = plan?.perfil?.pesoObjetivoKg;
  const monthAgo = logs.find((l) => l.date <= Date.now() - 28 * 86_400_000)?.weight;
  const data = useMemo(
    () => [...logs].reverse().map((l) => ({ t: l.date, weight: l.weight })),
    [logs],
  );

  return (
    <section className="rounded-2xl bg-white p-4 shadow-sm">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="flex items-center gap-2 text-lg font-semibold"><Scale className="h-5 w-5 text-primary" /> {t('weight.title')}</h2>
        <Button variant="outline" size="sm" onClick={() => setAdding(true)}><Plus /> {t('weight.logBtn')}</Button>
      </div>

      <div className="grid grid-cols-3 gap-2 text-center">
        <Tile label={t('weight.current')} value={current ? `${coma(round(current, 1))} kg` : '–'} />
        <Tile
          label={t('weight.fourWeeks')}
          value={current && monthAgo ? `${current - monthAgo > 0 ? '+' : ''}${coma(round(current - monthAgo, 1))} kg` : '–'}
        />
        <Tile label={t('weight.toTarget')} value={current && target ? `${coma(round(Math.abs(current - target), 1))} kg` : target ? `${target} kg` : '–'} />
      </div>

      {data.length > 1 && (
        <div className="mt-4 h-40" aria-label={t('weight.chartAria')}>
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
              <CartesianGrid vertical={false} stroke="#eef0f2" />
              <XAxis
                dataKey="t"
                type="number"
                scale="time"
                domain={['dataMin', 'dataMax']}
                tickFormatter={(ts) => new Date(ts).toLocaleDateString(locale, { day: 'numeric', month: 'short' })}
                tick={{ fontSize: 11, fill: '#6b7280' }}
                axisLine={false}
                tickLine={false}
                minTickGap={24}
              />
              <YAxis
                domain={['dataMin - 1', 'dataMax + 1']}
                tickFormatter={(v) => String(Math.round(v))}
                tick={{ fontSize: 11, fill: '#6b7280' }}
                axisLine={false}
                tickLine={false}
                width={40}
              />
              <Tooltip
                cursor={{ stroke: '#9ca3af', strokeDasharray: '3 3' }}
                content={({ active, payload }) =>
                  active && payload?.[0] ? (
                    <ChartTooltip
                      title={new Date(payload[0].payload.t).toLocaleDateString(locale, { weekday: 'short', day: 'numeric', month: 'short' })}
                      rows={[{ label: t('weight.title'), value: `${round(payload[0].payload.weight, 1)} kg`, color: LINE }]}
                    />
                  ) : null
                }
              />
              <Line type="monotone" dataKey="weight" stroke={LINE} strokeWidth={2} dot={data.length < 20 ? { r: 3, fill: LINE } : false} activeDot={{ r: 5, stroke: '#fff', strokeWidth: 2 }} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      )}

      {logs.length > 0 && (
        <ul className="mt-3 divide-y divide-gray-100 text-sm">
          {logs.slice(0, 5).map((l) => (
            <li key={l.id} className="flex items-center justify-between py-1.5">
              <span className="text-muted-foreground">
                {new Date(l.date).toLocaleDateString(locale, { weekday: 'short', day: 'numeric', month: 'short' })}
              </span>
              <span className="flex items-center gap-2">
                <span className="font-medium tabular-nums">{coma(round(l.weight, 1))} kg</span>
                <button
                  type="button"
                  className="rounded p-1.5 text-muted-foreground hover:bg-red-50 hover:text-destructive"
                  onClick={() => background(deleteWeight(uid, l.id), t('weight.deleteError'))}
                  aria-label={t('weight.deleteAria')}
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </span>
            </li>
          ))}
        </ul>
      )}

      {adding && <LogWeightDialog last={current} onClose={() => setAdding(false)} />}
    </section>
  );
}

function Tile({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg bg-gray-50 p-2">
      <div className="text-xs text-muted-foreground">{label}</div>
      <div className="text-lg font-semibold tabular-nums">{value}</div>
    </div>
  );
}

function LogWeightDialog({ last, onClose }: { last?: number; onClose: () => void }) {
  const { t } = useI18n();
  const uid = useUid();
  const [weight, setWeight] = useState(last ? String(round(last, 1)) : '');
  const [inicial] = useState(() => {
    const d = new Date();
    d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
    return d.toISOString().slice(0, 16);
  });
  const [date, setDate] = useState(inicial);
  const value = num(weight.replace(',', '.'));
  const valid = value >= 35 && value <= 250 && !Number.isNaN(new Date(date).getTime());
  // Sin tocar la fecha se guarda el instante exacto: el campo no tiene segundos y dos pesajes seguidos se desordenarían.
  const save = () => {
    if (!valid) return;
    background(addWeight(uid, value, date === inicial ? new Date() : new Date(date)), t('weight.saveError'));
    toast.success(t('weight.loggedToast', { kg: round(value, 1) }));
    onClose();
  };
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader className="text-left">
          <DialogTitle>{t('weight.dialogTitle')}</DialogTitle>
          <DialogDescription>{t('weight.dialogDesc')}</DialogDescription>
        </DialogHeader>
        <div className="flex items-center gap-2">
          <Input
            inputMode="decimal"
            value={weight}
            aria-label="Peso en kilos"
            onChange={(e) => setWeight(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && save()}
            className="h-12 w-32 text-center text-xl font-semibold"
            onFocus={(e) => e.target.select()}
          />
          <span className="text-lg text-muted-foreground">kg</span>
        </div>
        {weight !== '' && !valid && <p role="alert" className="text-sm text-destructive">El peso va en kilos, entre 35 y 250.</p>}
        <Input type="datetime-local" value={date} onChange={(e) => setDate(e.target.value)} className="h-11" />
        <Button className="h-12 text-base" onClick={save} disabled={!valid}>{t('common.save')}</Button>
      </DialogContent>
    </Dialog>
  );
}
