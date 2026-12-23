import { useEffect, type ReactNode } from 'react';
import { useLocation } from 'wouter';
import { BottomNavigation } from './BottomNavigation';
import { InstallPrompt } from './InstallPrompt';

export function AppLayout({ children }: { children: ReactNode }) {
  const [location] = useLocation();
  // Las llaves importan: un efecto no debe devolver el resultado de scrollTo().
  useEffect(() => {
    document.getElementById('main-scroll')?.scrollTo(0, 0);
  }, [location]);
  return (
    <div className="fixed inset-0 flex flex-col overflow-hidden">
      <main id="main-scroll" className="flex-1 overflow-y-auto overflow-x-hidden overscroll-contain bg-background">
        <div className="mx-auto max-w-2xl px-4 pb-8 pt-[calc(env(safe-area-inset-top)+16px)]">
          <InstallPrompt />
          {children}
        </div>
      </main>
      <BottomNavigation />
    </div>
  );
}
