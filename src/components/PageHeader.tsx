import type { ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';

export function PageHeader({ icon: Icon, title, action }: { icon: LucideIcon; title: string; action?: ReactNode }) {
  return (
    <div className="mb-4 flex items-center justify-between gap-3">
      <h1 className="flex items-center gap-2 text-2xl font-bold">
        <Icon className="h-6 w-6 text-primary" /> {title}
      </h1>
      {action}
    </div>
  );
}
