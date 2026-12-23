// Datos propios de Plato: perfil, carga de entrenamiento y ajustes del cálculo.

export type Objetivo = 'musculo' | 'mantener' | 'grasa';
export type TipoRunning = 'suave' | 'duro' | 'larga';
export type Intensidad = 'suave' | 'media' | 'dura';

export interface Running {
  tipo: TipoRunning;
  km: number;
  /** Gasto que da el reloj. Si existe, sustituye a la estimación por km. */
  kcalReloj?: number;
}

export interface Fuerza {
  minutos: number;
  intensidad: Intensidad;
}

export interface Carga {
  running: Running | null;
  fuerza: Fuerza | null;
}

/** Todo lo que se puede regular en Ajustes. */
export interface Regulacion {
  /** Multiplicador de vida diaria SIN contar el ejercicio. */
  factorVida: number;
  /** % de kcal de más si el objetivo es ganar músculo. */
  superavit: number;
  /** % de kcal de menos si el objetivo es perder grasa (máx. 20). */
  deficit: number;
  /** g/kg, igual todos los días. */
  proteina: number;
  /** g/kg según el running del día. */
  hidratosDescanso: number;
  hidratosSuave: number;
  hidratosDuro: number;
  kcalKmKg: number;
  kcalMinFuerza: number;
  /** Mínimo de kcal elegido a mano. Solo puede subir el mínimo seguro. */
  minimoKcal: number;
}

export interface Perfil {
  objetivo: Objetivo;
  sexo: 'hombre' | 'mujer';
  /** AAAA-MM-DD */
  nacimiento: string;
  alturaCm: number;
  /** Peso de la configuración. Si hay pesajes, mandan los pesajes. */
  pesoKg: number;
  pesoObjetivoKg?: number;
  /** Fecha de la meta (por ejemplo, la carrera). */
  fechaMeta?: string;
  presupuestoSemana: number;
  excluidos: string[];
  minutosCocina: number;
  /** Días que come de táper fuera: 0 = lunes … 6 = domingo. */
  diasTaper: number[];
  /** Ha marcado patología, embarazo, TCA o medicación relevante. */
  avisoSalud: boolean;
  regulacion: Regulacion;
}

export interface Plan {
  perfil: Perfil | null;
  /** Semana tipo, de lunes a domingo. */
  semana: Carga[];
  /** Cambios de un día concreto; mandan sobre la semana tipo. */
  dias: Record<string, Carga>;
}
