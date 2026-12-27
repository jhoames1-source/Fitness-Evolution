/**
 * MOTOR DE AYUNO INTERMITENTE Y VENTANAS METABÓLICAS (ESTILO FITIA)
 * Soporta protocolos 16:8, 14:10, 18:6, 12:12 y 20:4 con cálculo basado en
 * timestamps reales (resistente a cierres de pestaña o reinicios) y etapas fisiológicas.
 */
import type { MealSlot } from './types';

export type FastingProtocolId = '12:12' | '14:10' | '16:8' | '18:6' | '20:4';

export interface FastingProtocolSpec {
  id: FastingProtocolId;
  label: string;
  fastHours: number;
  eatHours: number;
  level: 'Principiante' | 'Intermedio' | 'Avanzado';
  description: string;
  recommendedSlots: MealSlot[];
}

export const FASTING_PROTOCOLS: FastingProtocolSpec[] = [
  {
    id: '12:12',
    label: '12:12 Circadiano',
    fastHours: 12,
    eatHours: 12,
    level: 'Principiante',
    description: 'Descanso digestivo nocturno natural sin saltar comidas principales.',
    recommendedSlots: ['breakfast', 'lunch', 'snack', 'dinner'],
  },
  {
    id: '14:10',
    label: '14:10 Adaptativo',
    fastHours: 14,
    eatHours: 10,
    level: 'Principiante',
    description: 'Ideal para iniciar control glucémico manteniendo buen volumen de entrenamiento.',
    recommendedSlots: ['breakfast', 'lunch', 'snack', 'dinner'],
  },
  {
    id: '16:8',
    label: '16:8 Leangains (Estándar)',
    fastHours: 16,
    eatHours: 8,
    level: 'Intermedio',
    description: 'Protocolo óptimo para pérdida de grasa y retención muscular (ej. comer 12:00 a 20:00).',
    recommendedSlots: ['lunch', 'snack', 'dinner'],
  },
  {
    id: '18:6',
    label: '18:6 Definición Profunda',
    fastHours: 18,
    eatHours: 6,
    level: 'Avanzado',
    description: 'Mayor oxidación lipídica y sensibilidad a la insulina en 2 comidas densas + 1 snack.',
    recommendedSlots: ['lunch', 'snack', 'dinner'],
  },
  {
    id: '20:4',
    label: '20:4 Guerrero Táctico',
    fastHours: 20,
    eatHours: 4,
    level: 'Avanzado',
    description: 'Ventana concentrada de 4 horas. Requiere alta densidad proteica e hidratación con electrolitos.',
    recommendedSlots: ['lunch', 'dinner'],
  },
];

export interface FastingState {
  protocol: FastingProtocolId;
  isActive: boolean;
  startedAt: string | null; // ISO UTC
  completedFasts: number;
}

export interface MetabolicStage {
  name: string;
  badge: string;
  minHours: number;
  summary: string;
}

export const METABOLIC_STAGES: MetabolicStage[] = [
  {
    name: 'Fase Anabólica y Digestiva',
    badge: '0–4 h',
    minHours: 0,
    summary: 'Absorción de nutrientes recientes; la insulina transporta glucosa y aminoácidos al músculo.',
  },
  {
    name: 'Descenso de Insulina',
    badge: '4–8 h',
    minHours: 4,
    summary: 'La glucemia se estabiliza y el cuerpo comienza a movilizar reservas energéticas.',
  },
  {
    name: 'Glucogenólisis Activa',
    badge: '8–12 h',
    minHours: 8,
    summary: 'Se agota gradualmente el glucógeno hepático y aumenta la oxidación de ácidos grasos.',
  },
  {
    name: 'Quema Lipídica y Cetosis Ligera',
    badge: '12–16 h',
    minHours: 12,
    summary: 'Elevación de cuerpos cetónicos y hormona de crecimiento para proteger la masa magra.',
  },
  {
    name: 'Autofagia y Renovación Celular',
    badge: '16+ h',
    minHours: 16,
    summary: 'Reciclaje de proteínas celulares dañadas y máxima eficiencia mitocondrial.',
  },
];

export interface FastingEvaluation {
  protocolSpec: FastingProtocolSpec;
  isActive: boolean;
  elapsedHours: number;
  elapsedFormatted: string;
  remainingHours: number;
  remainingFormatted: string;
  progressPct: number;
  goalCompleted: boolean;
  endsAtFormatted: string | null;
  currentStage: MetabolicStage;
  nextStage: MetabolicStage | null;
}

function formatDurationHours(hoursFloat: number): string {
  const totalSeconds = Math.max(0, Math.floor(hoursFloat * 3600));
  const h = Math.floor(totalSeconds / 3600);
  const m = Math.floor((totalSeconds % 3600) / 60);
  const s = totalSeconds % 60;
  return `${String(h).padStart(2, '0')}h ${String(m).padStart(2, '0')}m ${String(s).padStart(2, '0')}s`;
}

export function evaluateFastingStatus(
  state: FastingState,
  nowMs: number = Date.now()
): FastingEvaluation {
  const spec =
    FASTING_PROTOCOLS.find((p) => p.id === state.protocol) ?? FASTING_PROTOCOLS[2]!;

  if (!state.isActive || !state.startedAt) {
    return {
      protocolSpec: spec,
      isActive: false,
      elapsedHours: 0,
      elapsedFormatted: '00h 00m 00s',
      remainingHours: spec.fastHours,
      remainingFormatted: formatDurationHours(spec.fastHours),
      progressPct: 0,
      goalCompleted: false,
      endsAtFormatted: null,
      currentStage: METABOLIC_STAGES[0]!,
      nextStage: METABOLIC_STAGES[1]!,
    };
  }

  const startMs = new Date(state.startedAt).getTime();
  const elapsedMs = Math.max(0, nowMs - startMs);
  const elapsedHours = elapsedMs / (1000 * 3600);
  const remainingHours = Math.max(0, spec.fastHours - elapsedHours);
  const progressPct = Math.min(100, Math.round((elapsedHours / spec.fastHours) * 100));
  const goalCompleted = elapsedHours >= spec.fastHours;

  const endsAtDate = new Date(startMs + spec.fastHours * 3600 * 1000);
  const endsAtFormatted = endsAtDate.toLocaleTimeString('es-PE', {
    hour: '2-digit',
    minute: '2-digit',
  });

  let currentStage = METABOLIC_STAGES[0]!;
  let nextStage: MetabolicStage | null = METABOLIC_STAGES[1] ?? null;

  for (let i = 0; i < METABOLIC_STAGES.length; i++) {
    if (elapsedHours >= METABOLIC_STAGES[i]!.minHours) {
      currentStage = METABOLIC_STAGES[i]!;
      nextStage = METABOLIC_STAGES[i + 1] ?? null;
    }
  }

  return {
    protocolSpec: spec,
    isActive: true,
    elapsedHours,
    elapsedFormatted: formatDurationHours(elapsedHours),
    remainingHours,
    remainingFormatted: formatDurationHours(remainingHours),
    progressPct,
    goalCompleted,
    endsAtFormatted,
    currentStage,
    nextStage,
  };
}
