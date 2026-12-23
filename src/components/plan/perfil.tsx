import { todayKey } from '@/lib/dates';
import { cn } from '@/lib/utils';
import { REGULACION } from '@/plan/calculo';
import { ALERGENOS, LISTA_ALERGENOS, type Alergeno } from '@/data/alergenos';
import type { Objetivo, Perfil } from '@/plan/tipos';
import { aNumero, aTexto, Campo, Opciones } from './campos';

/** El perfil mientras se escribe: los números son texto hasta que se guarda. */
export interface Borrador {
  objetivo?: Objetivo;
  sexo?: Perfil['sexo'];
  nacimiento: string;
  alturaCm: string;
  pesoKg: string;
  pesoObjetivoKg: string;
  fechaMeta: string;
  presupuestoSemana: string;
  excluidos: string;
  alergenos: Alergeno[];
  minutosCocina: string;
  diasTaper: number[];
  avisoSalud: boolean;
}

export const borradorDe = (p?: Perfil | null): Borrador => ({
  objetivo: p?.objetivo,
  sexo: p?.sexo,
  nacimiento: p?.nacimiento ?? '',
  alturaCm: aTexto(p?.alturaCm),
  pesoKg: aTexto(p?.pesoKg),
  pesoObjetivoKg: aTexto(p?.pesoObjetivoKg),
  fechaMeta: p?.fechaMeta ?? '',
  presupuestoSemana: aTexto(p?.presupuestoSemana),
  excluidos: p?.excluidos.join(', ') ?? '',
  alergenos: p?.alergenos ?? [],
  minutosCocina: aTexto(p?.minutosCocina),
  diasTaper: p?.diasTaper ?? [],
  avisoSalud: p?.avisoSalud ?? false,
});

/** Un opcional mal escrito da NaN, para que la validación avise en vez de ignorarlo. */
const opcional = (t: string) => (t.trim() ? aNumero(t) ?? NaN : undefined);

export function perfilDe(b: Borrador, previo?: Perfil | null): Partial<Perfil> {
  return {
    objetivo: b.objetivo,
    sexo: b.sexo,
    nacimiento: b.nacimiento,
    alturaCm: aNumero(b.alturaCm),
    pesoKg: aNumero(b.pesoKg),
    pesoObjetivoKg: opcional(b.pesoObjetivoKg),
    fechaMeta: b.fechaMeta || undefined,
    presupuestoSemana: aNumero(b.presupuestoSemana),
    excluidos: [...new Set(b.excluidos.split(/[,\n]/).map((x) => x.trim()).filter(Boolean))],
    alergenos: b.alergenos,
    minutosCocina: aNumero(b.minutosCocina),
    diasTaper: b.diasTaper,
    avisoSalud: b.avisoSalud,
    regulacion: previo?.regulacion ?? REGULACION,
  };
}

export type Errores = Partial<Record<keyof Perfil, string>>;
interface Props { b: Borrador; set: (cambio: Partial<Borrador>) => void; e: Errores }

export function CamposCuerpo({ b, set, e, sinPeso }: Props & { sinPeso?: boolean }) {
  return (
    <div className="space-y-4">
      <Opciones etiqueta="Sexo" valor={b.sexo} onCambio={(sexo) => set({ sexo })} error={e.sexo} opciones={[['hombre', 'Hombre'], ['mujer', 'Mujer']]} />
      <Campo etiqueta="Fecha de nacimiento" tipo="date" max={todayKey()} valor={b.nacimiento} onCambio={(nacimiento) => set({ nacimiento })} error={e.nacimiento} />
      <div className="grid grid-cols-2 gap-3">
        <Campo etiqueta="Altura" unidad="cm" valor={b.alturaCm} onCambio={(alturaCm) => set({ alturaCm })} error={e.alturaCm} />
        {!sinPeso && <Campo etiqueta="Peso" unidad="kg" valor={b.pesoKg} onCambio={(pesoKg) => set({ pesoKg })} error={e.pesoKg} />}
      </div>
      <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm">
        <input type="checkbox" checked={b.avisoSalud} onChange={(x) => set({ avisoSalud: x.target.checked })} className="mt-0.5 h-5 w-5 flex-none accent-primary" />
        <span>Tengo una patología, estoy en embarazo o lactancia, tengo o he tenido un trastorno de la conducta alimentaria, o tomo medicación relevante.</span>
      </label>
    </div>
  );
}

export function CamposObjetivo({ b, set, e }: Props) {
  return (
    <div className="space-y-4">
      <Opciones
        columnas
        etiqueta="¿Qué buscas ahora?"
        valor={b.objetivo}
        onCambio={(objetivo) => set({ objetivo })}
        error={e.objetivo}
        opciones={[
          ['musculo', 'Ganar músculo', 'Un poco más de energía de la que gastas'],
          ['mantener', 'Mantener y rendir', 'Comes lo que gastas'],
          ['grasa', 'Perder grasa', 'Un poco menos, sin tocar la proteína'],
        ]}
      />
      <div className="grid grid-cols-2 gap-3">
        <Campo etiqueta="Peso meta (opcional)" unidad="kg" valor={b.pesoObjetivoKg} onCambio={(pesoObjetivoKg) => set({ pesoObjetivoKg })} error={e.pesoObjetivoKg} />
        <Campo etiqueta="Fecha meta (opcional)" tipo="date" valor={b.fechaMeta} onCambio={(fechaMeta) => set({ fechaMeta })} error={e.fechaMeta} />
      </div>
      <p className="text-sm text-muted-foreground">La fecha puede ser, por ejemplo, el día de tu carrera.</p>
    </div>
  );
}

const LETRAS = ['L', 'M', 'X', 'J', 'V', 'S', 'D'];
const NOMBRES = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'];

export function CamposCocina({ b, set, e }: Props) {
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3">
        <Campo etiqueta="Presupuesto semanal" unidad="€" valor={b.presupuestoSemana} onCambio={(presupuestoSemana) => set({ presupuestoSemana })} error={e.presupuestoSemana} />
        <Campo etiqueta="Tiempo para cocinar" unidad="min/día" valor={b.minutosCocina} onCambio={(minutosCocina) => set({ minutosCocina })} error={e.minutosCocina} />
      </div>
      <p className="text-sm text-muted-foreground">Pon 0 € si no quieres límite de presupuesto.</p>
      <fieldset>
        <legend className="mb-1.5 text-sm font-medium">Alergias e intolerancias (opcional)</legend>
        <div className="flex flex-wrap gap-1.5">
          {LISTA_ALERGENOS.map((a) => {
            const on = b.alergenos.includes(a);
            return (
              <button
                key={a}
                type="button"
                aria-pressed={on}
                onClick={() => set({ alergenos: on ? b.alergenos.filter((x) => x !== a) : LISTA_ALERGENOS.filter((x) => x === a || b.alergenos.includes(x)) })}
                className={cn('min-h-10 rounded-full border px-3 text-sm', on ? 'border-primary bg-primary text-primary-foreground' : 'border-gray-200 bg-white')}
              >
                {ALERGENOS[a]}
              </button>
            );
          })}
        </div>
        {b.alergenos.length > 0 && (
          <p className="mt-2 text-sm text-muted-foreground">
            Plato te avisa, pero sus datos pueden estar incompletos o mal. Lee siempre la etiqueta. Marca lo mismo en tu perfil de Táper: allí se vigila cada ingrediente.
          </p>
        )}
      </fieldset>
      <Campo etiqueta="Alimentos que no quieres (opcional)" tipo="text" ayuda="Sepáralos con comas." placeholder="champiñón, hígado" valor={b.excluidos} onCambio={(excluidos) => set({ excluidos })} />
      <fieldset>
        <legend className="mb-1.5 text-sm font-medium">Días que comes de táper fuera</legend>
        <div className="flex gap-1.5">
          {LETRAS.map((l, i) => {
            const on = b.diasTaper.includes(i);
            return (
              <button
                key={l}
                type="button"
                aria-pressed={on}
                aria-label={NOMBRES[i]}
                onClick={() => set({ diasTaper: on ? b.diasTaper.filter((d) => d !== i) : [...b.diasTaper, i].sort() })}
                className={cn('h-11 min-w-0 flex-1 rounded-xl border text-sm font-medium', on ? 'border-primary bg-primary text-primary-foreground' : 'border-gray-200 bg-white')}
              >
                {l}
              </button>
            );
          })}
        </div>
      </fieldset>
    </div>
  );
}
