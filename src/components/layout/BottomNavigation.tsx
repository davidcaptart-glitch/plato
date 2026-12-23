import { Link, useLocation } from 'wouter';
import { BarChart2, NotebookPen, Salad, SlidersHorizontal, type LucideIcon } from 'lucide-react';
import { useI18n, type TranslationKey } from '@/lib/i18n';
import { cn } from '@/lib/utils';

const items: Array<{ key: TranslationKey; href: string; icon: LucideIcon; incluye?: string[] }> = [
  { key: 'nav.today', href: '/', icon: Salad, incluye: ['/taper', '/entrenos', '/preguntar'] },
  { key: 'nav.log', href: '/diary', icon: NotebookPen, incluye: ['/meals', '/food'] },
  { key: 'nav.progress', href: '/stats', icon: BarChart2 },
  { key: 'nav.settings', href: '/ajustes', icon: SlidersHorizontal, incluye: ['/import'] },
];

export function BottomNavigation() {
  const [location] = useLocation();
  const { t } = useI18n();
  return (
    <nav className="z-40 flex-none border-t border-gray-200 bg-white pb-[env(safe-area-inset-bottom)]">
      <div className="mx-auto grid h-16 max-w-3xl grid-cols-4">
        {items.map(({ key, href, icon: Icon, incluye }) => {
          const active = location === href || Boolean(incluye?.includes(location));
          return (
            <Link
              key={href}
              href={href}
              aria-current={active ? 'page' : undefined}
              className={cn(
                'flex flex-col items-center justify-center gap-1 text-xs transition-colors',
                active ? 'font-semibold text-primary' : 'text-gray-600',
              )}
              onClick={() => {
                if (active) document.getElementById('main-scroll')?.scrollTo({ top: 0, behavior: 'smooth' });
              }}
            >
              <Icon className="h-6 w-6" />
              {t(key)}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
