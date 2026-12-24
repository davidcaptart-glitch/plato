// Datos propios de Plato: perfil, carga de entrenamiento y ajustes del cálculo.

import type { Alergeno } from '@/data/alergenos';
import type { Contornos } from './contornos';

export type Objetivo = 'musculo' | 'mantener' | 'grasa';
/** Lo que se busca; se pueden juntar varias (ver metas.ts). */
export type Meta = 'agilidad' | 'elasticidad' | 'adelgazar' | 'fibrado' | 'musculo' | 'volumen' | 'fuerza' | 'correr' | 'energia' | 'mantener';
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

export type TipoBoxeo = 'sombra' | 'pies' | 'saco';
export interface Boxeo {
  tipo: TipoBoxeo;
  /** De principio a fin, con los descansos entre asaltos. */
  minutos: number;
  intensidad: Intensidad;
  kcalReloj?: number;
}

export interface Carga {
  running: Running | null;
  fuerza: Fuerza | null;
  /** Solo está si ese día se boxea. */
  boxeo?: Boxeo;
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
  /** La energía que piden las metas: más, igual o menos de lo que gastas. */
  objetivo: Objetivo;
  /** Sin ellas (perfiles de antes de la 2.0) manda `objetivo`. */
  metas?: Meta[];
  /** El objetivo con tus palabras. No sale de Plato. */
  metaTexto?: string;
  /** Día en que empezó este objetivo. */
  metaDesde?: string;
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
  /** Alérgenos que evita, de los 14 de la UE. */
  alergenos: Alergeno[];
  minutosCocina: number;
  /** Días que come de táper fuera: 0 = lunes … 6 = domingo. */
  diasTaper: number[];
  /** Ha marcado patología, embarazo, TCA o medicación relevante. */
  avisoSalud: boolean;
  regulacion: Regulacion;
}

/** Cómo se ha sentido un día, de 1 a 5. */
export interface Sensacion {
  hambre?: number;
  energia?: number;
  /** Cómo de ágil y de suelto te notas. Se pregunta una vez por semana, si está en tu objetivo. */
  agilidad?: number;
  elasticidad?: number;
}

/** Respuesta a una propuesta de ajuste. Los aceptados suman desde su fecha. */
export interface Ajuste {
  fecha: string;
  kcal: number;
  aceptado: boolean;
  motivo: string;
}

export interface Plan {
  perfil: Perfil | null;
  /** Semana tipo, de lunes a domingo. */
  semana: Carga[];
  /** Cambios de un día concreto; mandan sobre la semana tipo. */
  dias: Record<string, Carga>;
  sensaciones: Record<string, Sensacion>;
  /** Contorno de cintura en centímetros, por día. */
  cintura: Record<string, number>;
  /** Pecho, brazo, cadera y muslo en centímetros, por día. */
  contornos: Contornos;
  /** Agua bebida en ml, por día. */
  agua: Record<string, number>;
  /** Meta de agua elegida a mano, en ml. Sin ella se usa la referencia. */
  aguaMeta?: number;
  /** Por fecha, del más antiguo al más reciente. */
  ajustes: Ajuste[];
  /** Códigos de los alimentos favoritos. */
  favoritos: string[];
  /** Entrenos de otras apps ya respondidos (ver suite/entrenos.ts). Empiezan por su fecha. */
  entrenosVistos: string[];
  /** Aplicar sin preguntar lo que llegue de las apps de entreno. */
  entrenosSolos: boolean;
  /** Comidas de Táper ya pasadas al diario, como «fecha|momento». */
  comidosVistos: string[];
  /** Días en los que has dicho que no comiste nada fuera del menú. */
  cerrados: string[];
  /** Desde cuándo valen el objetivo y la regulación actuales. Vacío = desde siempre. */
  desde: string;
}
