import { useState } from 'react';
import { ChevronRight } from 'lucide-react';
import type { Carga } from '@/plan/tipos';
import { CargaDialog, textoCarga } from './CargaDialog';

export const DIAS = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];

export function SemanaEditor({ semana, onCambio }: { semana: Carga[]; onCambio: (s: Carga[]) => void }) {
  const [editando, setEditando] = useState<number | null>(null);
  return (
    <>
      <ul className="divide-y divide-gray-100 overflow-hidden rounded-2xl bg-white shadow-sm">
        {semana.map((c, i) => (
          <li key={DIAS[i]}>
            <button type="button" onClick={() => setEditando(i)} className="flex min-h-[52px] w-full items-center gap-3 px-4 py-2 text-left hover:bg-gray-50">
              <span className="w-24 flex-none font-medium">{DIAS[i]}</span>
              <span className={`flex-1 text-sm ${c.running || c.fuerza ? '' : 'text-muted-foreground'}`}>{textoCarga(c)}</span>
              <ChevronRight className="h-4 w-4 flex-none text-muted-foreground" />
            </button>
          </li>
        ))}
      </ul>
      {editando !== null && (
        <CargaDialog
          titulo={DIAS[editando]}
          descripcion="Lo que entrenas este día en una semana normal."
          carga={semana[editando]}
          onGuardar={(c) => onCambio(semana.map((x, i) => (i === editando ? c : x)))}
          onCerrar={() => setEditando(null)}
        />
      )}
    </>
  );
}
