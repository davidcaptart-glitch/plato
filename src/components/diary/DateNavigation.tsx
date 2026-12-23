import { useRef } from 'react';
import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { addDays, formatDayShort, isValidDayKey, relativeDayLabel, todayKey, weekdayShort, type DayKey } from '@/lib/dates';
import { useI18n } from '@/lib/i18n';

export function DateNavigation({ day, onChange }: { day: DayKey; onChange: (day: DayKey) => void }) {
  const { lang, t } = useI18n();
  const input = useRef<HTMLInputElement>(null);
  const today = todayKey();
  const label = relativeDayLabel(day, today, lang);

  const openPicker = () => {
    const el = input.current;
    if (!el) return;
    try {
      el.showPicker();
    } catch {
      el.focus();
      el.click();
    }
  };

  return (
    <div className="my-3 flex items-center justify-center gap-2">
      <Button variant="outline" size="icon" className="h-10 w-10 bg-white" onClick={() => onChange(addDays(day, -1))} aria-label={t('date.prevDay')}>
        <ChevronLeft className="h-4 w-4" />
      </Button>

      <div className="relative">
        <Button variant="outline" className="h-10 min-w-[150px] gap-2 bg-white px-4 text-base tabular-nums" onClick={openPicker}>
          <CalendarDays className="h-4 w-4" />
          <span>{formatDayShort(day)}</span>
          <span className="text-sm font-normal text-muted-foreground">{label ?? weekdayShort(day, lang)}</span>
        </Button>
        <input
          ref={input}
          type="date"
          value={day}
          onChange={(e) => isValidDayKey(e.target.value) && onChange(e.target.value)}
          className="pointer-events-none absolute inset-0 opacity-0"
          tabIndex={-1}
          aria-hidden
        />
      </div>

      <Button variant="outline" size="icon" className="h-10 w-10 bg-white" onClick={() => onChange(addDays(day, 1))} aria-label={t('date.nextDay')}>
        <ChevronRight className="h-4 w-4" />
      </Button>

      {day !== today && (
        <Button variant="ghost" size="sm" className="h-10 px-2 text-primary" onClick={() => onChange(today)}>
          {t('date.today')}
        </Button>
      )}
    </div>
  );
}
