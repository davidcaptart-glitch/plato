import { Link } from 'wouter';
import { ChevronRight, Ruler } from 'lucide-react';
import { usePlan } from '@/hooks/plan';
import type { DayKey } from '@/lib/dates';
import { tocaMedir } from '@/plan/cintura';

/** Solo sale si ya te mides la cintura y han pasado dos semanas. */
export function AvisoCintura({ hoy }: { hoy: DayKey }) {
  const { plan } = usePlan();
  const dias = plan && tocaMedir(plan, hoy);
  if (!dias) return null;
  return (
    <Link href="/datos" className="flex items-center gap-3 rounded-2xl bg-white p-4 shadow-sm">
      <span className="flex h-10 w-10 flex-none items-center justify-center rounded-xl bg-primary/10 text-primary"><Ruler className="h-5 w-5" aria-hidden="true" /></span>
      <span className="min-w-0 flex-1">
        <span className="block font-semibold">Toca medirte la cintura</span>
        <span className="block text-sm text-muted-foreground">Han pasado {dias} días desde la última medida.</span>
      </span>
      <ChevronRight className="h-5 w-5 flex-none text-gray-400" aria-hidden="true" />
    </Link>
  );
}
