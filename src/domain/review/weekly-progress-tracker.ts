/**
 * MOTOR INTEGRAL DE REGISTRO SEMANAL Y DICTAMEN DE AVANCE ESPERADO
 * Evalúa simultáneamente:
 *  1. El avance semanal real en ENTRENAMIENTO (sesiones, series, kcal quemadas, pasos/km).
 *  2. El avance semanal real en NUTRICIÓN (días registrados, kcal promedio, proteína g/kg, agua).
 *  3. El DICTAMEN FISIOLÓGICO FINAL ("¿Qué avance debo estar teniendo?"):
 *     - Cambio esperado por semana en peso (kg), cintura (cm) y fuerza/rendimiento.
 *     - Proyección real según la semana actual vs. meta teórica del plan y pesajes en báscula.
 */
import type {
  BodyMeasurementRecord,
  FoodLogRecord,
  GoalRecord,
  ProfileRecord,
  StepLogRecord,
  SymptomLogRecord,
  WaterLogRecord,
  WeightLogRecord,
  WorkoutSessionRecord,
} from '../../data/local/schema';
import { bmr, tdee, waterTargetMl } from '../calc/energy';

export interface DailyWeekSlotSummary {
  date: string;
  dayShort: string; // Lun, Mar, Mié, Jue, Vie, Sáb, Dom
  dayLabel: string;
  isToday: boolean;
  isFuture: boolean;
  workoutsCompleted: number;
  setsCompleted: number;
  workoutBurnedKcal: number;
  steps: number;
  distanceKm: number;
  loggedMealsCount: number;
  consumedKcal: number;
  consumedProteinG: number;
  consumedCarbsG: number;
  consumedFatG: number;
  waterMl: number;
  metCalorieTarget: boolean;
  metProteinTarget: boolean;
  status: 'optimal' | 'partial' | 'pending' | 'empty';
}

export interface TrainingWeeklyEvaluation {
  completedSessions: number;
  plannedSessions: number;
  adherencePct: number;
  totalEffectiveSets: number;
  totalWorkoutKcal: number;
  totalSteps: number;
  totalDistanceKm: number;
  avgDailySteps: number;
  stepGoal: number;
  statusBadge: 'En Progresión Óptima' | 'Ritmo Moderado' | 'Bajo Estímulo' | 'Semana en Inicio';
  summaryText: string;
  nextWeekAction: string;
}

export interface NutritionWeeklyEvaluation {
  daysLogged: number;
  daysElapsedInWeek: number;
  daysMetCalorieWindow: number;
  daysMetProteinGoal: number;
  adherencePct: number;
  avgConsumedKcal: number;
  targetKcal: number;
  avgProteinG: number;
  targetProteinG: number;
  proteinPerKg: number;
  avgWaterMl: number;
  targetWaterMl: number;
  estimatedWeeklyNetBalanceKcal: number;
  statusBadge: 'Control Preciso' | 'Adherencia Aceptable' | 'Desfase Calórico' | 'Faltan Registros';
  summaryText: string;
  nextWeekAction: string;
}

export interface ExpectedProgressBenchmark {
  goalLabel: string;
  /** Ritmo semanal ideal siguiendo el plan al 100% (kg/semana, negativo = bajar, positivo = subir) */
  idealWeeklyWeightDeltaKgMin: number;
  idealWeeklyWeightDeltaKgMax: number;
  /** Ritmo estimado según lo registrado realmente esta semana */
  projectedRealWeeklyDeltaKg: number;
  /** Cambio real medido en báscula si hay registros previos */
  measuredScaleDeltaKg: number | null;
  /** Cambio esperado en cintura (cm/semana) */
  expectedWeeklyWaistDeltaCm: string;
  measuredWaistDeltaCm: number | null;
  /** Peso que debería marcar al finalizar esta semana y en 4 semanas */
  expectedWeightEndOfWeekKg: number;
  expectedWeightIn4WeeksKg: number;
  estimatedWeeksToGoal: number | null;
  /** Avance concreto esperado en gimnasio / calistenia */
  expectedStrengthBenchmark: string;
  /** Avance concreto esperado en composición corporal y energía */
  expectedBodyBenchmark: string;
  /** Dictamen ejecutivo final en lenguaje claro */
  verdictTitle: string;
  verdictLevel: 'on_track' | 'recomposition' | 'needs_consistency' | 'adjust_plan';
  verdictParagraph: string;
  actionChecklist: string[];
}

export interface ComprehensiveWeeklyReport {
  weekStart: string; // Lunes YYYY-MM-DD
  weekEnd: string;   // Domingo YYYY-MM-DD
  weekRangeLabel: string;
  overallScorePct: number;
  days: DailyWeekSlotSummary[];
  training: TrainingWeeklyEvaluation;
  nutrition: NutritionWeeklyEvaluation;
  expectedProgress: ExpectedProgressBenchmark;
}

const DAY_SHORT_ES = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];
const DAY_FULL_ES = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];

/**
 * Obtiene el Lunes (inicio ISO de semana) para cualquier fecha YYYY-MM-DD
 */
export function getIsoWeekMonday(dateStr: string): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y || 2026, (m || 1) - 1, d || 1));
  const day = dt.getUTCDay(); // 0 = Dom, 1 = Lun ...
  const diffToMonday = day === 0 ? -6 : 1 - day;
  dt.setUTCDate(dt.getUTCDate() + diffToMonday);
  return dt.toISOString().slice(0, 10);
}

export function addDaysIso(dateStr: string, offsetDays: number): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y || 2026, (m || 1) - 1, d || 1));
  dt.setUTCDate(dt.getUTCDate() + offsetDays);
  return dt.toISOString().slice(0, 10);
}

export interface WeeklyTrackerParams {
  referenceDate?: string; // Por defecto hoy YYYY-MM-DD
  todayDate?: string;
  profile: ProfileRecord;
  goal: GoalRecord | null;
  workoutSessions: WorkoutSessionRecord[];
  foodLogs: FoodLogRecord[];
  waterLogs: WaterLogRecord[];
  stepLogs: StepLogRecord[];
  weightLogs: WeightLogRecord[];
  measurements: BodyMeasurementRecord[];
  symptoms?: SymptomLogRecord[];
}

export function buildComprehensiveWeeklyReport(
  params: WeeklyTrackerParams
): ComprehensiveWeeklyReport {
  const todayStr = params.todayDate ?? new Date().toISOString().slice(0, 10);
  const refDate = params.referenceDate ?? todayStr;
  const weekStart = getIsoWeekMonday(refDate);
  const weekEnd = addDaysIso(weekStart, 6);

  const { profile, goal } = params;

  // Peso más reciente para cálculos metabólicos precisos
  const sortedWeights = [...params.weightLogs]
    .filter((w) => !w.deletedAt)
    .sort((a, b) => b.date.localeCompare(a.date));
  const currentWeightKg = sortedWeights[0]?.weightKg ?? profile.initialWeightKg ?? 75;

  const userBmr = bmr(
    {
      sex: profile.sex,
      birthDate: profile.birthDate,
      heightCm: profile.heightCm,
      weightKg: currentWeightKg,
    },
    profile.bmrMethod
  );
  const estimatedTdee = tdee(userBmr, {
    dailyActivity: profile.dailyActivity,
    trainingDaysPerWeek: profile.trainingDaysPerWeek,
    sessionMinutes: 70,
    avgDailySteps: profile.avgDailySteps,
  });

  const targetKcal = goal?.planCalories ?? Math.max(1500, Math.round(estimatedTdee - 450));
  const targetProteinG = goal?.proteinG ?? Math.round(currentWeightKg * 2.0);
  const targetWaterMl = waterTargetMl(currentWeightKg, 60);
  const stepGoal = profile.avgDailySteps || 8000;
  const plannedSessions = profile.trainingDaysPerWeek || 5;

  const days: DailyWeekSlotSummary[] = [];

  for (let i = 0; i < 7; i++) {
    const dStr = addDaysIso(weekStart, i);
    const isToday = dStr === todayStr;
    const isFuture = dStr > todayStr;

    const daySessions = params.workoutSessions.filter(
      (s) => !s.deletedAt && s.date === dStr && s.status === 'completed'
    );
    const dayFoods = params.foodLogs.filter((f) => !f.deletedAt && f.date === dStr);
    const dayWater = params.waterLogs.filter((w) => !w.deletedAt && w.date === dStr);
    const dayStep = params.stepLogs.find((s) => !s.deletedAt && s.date === dStr);

    let setsCompleted = 0;
    let workoutBurnedKcal = 0;
    for (const sess of daySessions) {
      const matchSets = sess.notes?.match(/(\d+)\s*series/i);
      const matchKcal = sess.notes?.match(/(\d+)\s*kcal/i);
      setsCompleted += matchSets ? parseInt(matchSets[1]!, 10) : 14;
      workoutBurnedKcal += matchKcal ? parseInt(matchKcal[1]!, 10) : 300;
    }

    const steps = dayStep?.steps ?? 0;
    const distanceKm = dayStep?.distanceKm ?? parseFloat((steps * 0.00075).toFixed(2));
    const consumedKcal = Math.round(dayFoods.reduce((a, b) => a + b.nutrients.kcal, 0));
    const consumedProteinG = Math.round(dayFoods.reduce((a, b) => a + b.nutrients.proteinG, 0));
    const consumedCarbsG = Math.round(dayFoods.reduce((a, b) => a + b.nutrients.carbsG, 0));
    const consumedFatG = Math.round(dayFoods.reduce((a, b) => a + b.nutrients.fatG, 0));
    const waterMl = dayWater.reduce((a, b) => a + b.amountMl, 0);

    const metCalorieTarget =
      dayFoods.length > 0 && Math.abs(consumedKcal - targetKcal) <= Math.max(180, targetKcal * 0.12);
    const metProteinTarget = dayFoods.length > 0 && consumedProteinG >= targetProteinG * 0.85;

    let status: DailyWeekSlotSummary['status'] = 'empty';
    if (isFuture) {
      status = 'pending';
    } else if ((metCalorieTarget && metProteinTarget) || (daySessions.length > 0 && dayFoods.length > 0)) {
      status = 'optimal';
    } else if (dayFoods.length > 0 || daySessions.length > 0 || steps >= stepGoal * 0.6) {
      status = 'partial';
    }

    days.push({
      date: dStr,
      dayShort: DAY_SHORT_ES[i]!,
      dayLabel: DAY_FULL_ES[i]!,
      isToday,
      isFuture,
      workoutsCompleted: daySessions.length,
      setsCompleted,
      workoutBurnedKcal,
      steps,
      distanceKm,
      loggedMealsCount: dayFoods.length,
      consumedKcal,
      consumedProteinG,
      consumedCarbsG,
      consumedFatG,
      waterMl,
      metCalorieTarget,
      metProteinTarget,
      status,
    });
  }

  const elapsedDays = days.filter((d) => !d.isFuture);
  const daysElapsedCount = Math.max(1, elapsedDays.length);

  // --- 1. EVALUACIÓN DE ENTRENAMIENTO ---
  const completedSessions = days.reduce((a, d) => a + d.workoutsCompleted, 0);
  const totalEffectiveSets = days.reduce((a, d) => a + d.setsCompleted, 0);
  const totalWorkoutKcal = days.reduce((a, d) => a + d.workoutBurnedKcal, 0);
  const totalSteps = days.reduce((a, d) => a + d.steps, 0);
  const totalDistanceKm = parseFloat(days.reduce((a, d) => a + d.distanceKm, 0).toFixed(2));
  const avgDailySteps = Math.round(totalSteps / daysElapsedCount);

  // Escalar sesiones esperadas al día actual de la semana para no penalizar un Lunes o Martes
  const expectedSessionsSoFar = Math.max(1, Math.round((plannedSessions * daysElapsedCount) / 7));
  const rawTrainingPct = Math.round((completedSessions / Math.max(1, plannedSessions)) * 100);
  const pacedTrainingPct = Math.min(
    100,
    Math.round((completedSessions / expectedSessionsSoFar) * 80 + Math.min(20, (avgDailySteps / stepGoal) * 20))
  );
  const trainingAdherencePct = daysElapsedCount >= 6 ? Math.min(100, rawTrainingPct) : pacedTrainingPct;

  let trainingBadge: TrainingWeeklyEvaluation['statusBadge'] = 'En Progresión Óptima';
  let trainingSummary = '';
  let trainingNextAction = '';

  if (completedSessions === 0 && daysElapsedCount <= 2) {
    trainingBadge = 'Semana en Inicio';
    trainingSummary = `Semana recién iniciada (${completedSessions}/${plannedSessions} sesiones). Llevas ${totalSteps.toLocaleString()} pasos (${totalDistanceKm} km).`;
    trainingNextAction = 'Completa tu primera sesión de fuerza o calistenia y presiona "✅ Finalizar Sesión" para registrar tu volumen.';
  } else if (trainingAdherencePct >= 80) {
    trainingBadge = 'En Progresión Óptima';
    trainingSummary = `Has cumplido ${completedSessions} de ${plannedSessions} sesiones (${totalEffectiveSets} series efectivas, +${totalWorkoutKcal} kcal activas) y ${totalDistanceKm} km caminados.`;
    trainingNextAction = 'La próxima semana aplica sobrecarga progresiva: añade +1 a 2 repeticiones por serie o sube +2.5 kg en el ejercicio principal.';
  } else if (trainingAdherencePct >= 50) {
    trainingBadge = 'Ritmo Moderado';
    trainingSummary = `Llevas ${completedSessions} de ${plannedSessions} sesiones (${totalEffectiveSets} series) y un promedio de ${avgDailySteps.toLocaleString()} pasos/día.`;
    trainingNextAction = 'Prioriza completar las sesiones de grupos musculares grandes para asegurar el estímulo de retención muscular.';
  } else {
    trainingBadge = 'Bajo Estímulo';
    trainingSummary = `Solo se registran ${completedSessions} de ${plannedSessions} sesiones planificadas esta semana.`;
    trainingNextAction = 'Recuerda pulsar "✅ Finalizar Sesión" al terminar de entrenar; si tienes poco tiempo, usa una sesión táctica de 30 min.';
  }

  // --- 2. EVALUACIÓN DE NUTRICIÓN ---
  const loggedDaysList = elapsedDays.filter((d) => d.loggedMealsCount > 0);
  const daysLogged = loggedDaysList.length;
  const daysMetCalorieWindow = loggedDaysList.filter((d) => d.metCalorieTarget).length;
  const daysMetProteinGoal = loggedDaysList.filter((d) => d.metProteinTarget).length;

  const avgConsumedKcal =
    daysLogged > 0
      ? Math.round(loggedDaysList.reduce((a, d) => a + d.consumedKcal, 0) / daysLogged)
      : 0;
  const avgProteinG =
    daysLogged > 0
      ? Math.round(loggedDaysList.reduce((a, d) => a + d.consumedProteinG, 0) / daysLogged)
      : 0;
  const proteinPerKg = parseFloat((avgProteinG / Math.max(40, currentWeightKg)).toFixed(2));
  const avgWaterMl = Math.round(elapsedDays.reduce((a, d) => a + d.waterMl, 0) / daysElapsedCount);

  const loggingCoveragePct = Math.min(100, Math.round((daysLogged / daysElapsedCount) * 100));
  const calPrecisionPct =
    daysLogged > 0 ? Math.round((daysMetCalorieWindow / daysLogged) * 100) : 0;
  const protPrecisionPct =
    daysLogged > 0 ? Math.round((daysMetProteinGoal / daysLogged) * 100) : 0;

  const nutritionAdherencePct =
    daysLogged === 0
      ? 0
      : Math.min(100, Math.round(loggingCoveragePct * 0.35 + calPrecisionPct * 0.35 + protPrecisionPct * 0.30));

  // Balance calórico semanal proyectado a 7 días
  const dailyNetKcal = daysLogged > 0 ? avgConsumedKcal - estimatedTdee : targetKcal - estimatedTdee;
  const estimatedWeeklyNetBalanceKcal = Math.round(dailyNetKcal * 7);

  let nutritionBadge: NutritionWeeklyEvaluation['statusBadge'] = 'Control Preciso';
  let nutritionSummary = '';
  let nutritionNextAction = '';

  if (daysLogged === 0) {
    nutritionBadge = 'Faltan Registros';
    nutritionSummary = 'Aún no hay comidas registradas en los días transcurridos de esta semana.';
    nutritionNextAction = 'Usa Dictado por Voz IA o Foto del Plato para registrar tus comidas en menos de 15 segundos.';
  } else if (nutritionAdherencePct >= 78) {
    nutritionBadge = 'Control Preciso';
    nutritionSummary = `Promedio de ${avgConsumedKcal} kcal/día (meta ${targetKcal}) y ${avgProteinG}g de proteína (${proteinPerKg} g/kg) en ${daysLogged}/${daysElapsedCount} días registrados.`;
    nutritionNextAction = 'Excelente precisión de macros. Mantén exactamente esta ingesta proteica e hidratación.';
  } else if (nutritionAdherencePct >= 50) {
    nutritionBadge = 'Adherencia Aceptable';
    nutritionSummary = `Promedio de ${avgConsumedKcal} kcal/día y ${avgProteinG}g de proteína (${daysMetProteinGoal}/${daysLogged} días con proteína óptima).`;
    nutritionNextAction =
      avgProteinG < targetProteinG * 0.85
        ? `Te faltan ~${Math.max(10, targetProteinG - avgProteinG)}g de proteína diaria: suma 1 lata de atún, 3 claras o 120g de pollo.`
        : 'Ajusta ligeramente las porciones de carbohidratos/grasas para cuadrar tu ventana calórica.';
  } else {
    nutritionBadge = 'Desfase Calórico';
    nutritionSummary = `Se registraron ${daysLogged} de ${daysElapsedCount} días con promedio de ${avgConsumedKcal} kcal vs ${targetKcal} kcal objetivo.`;
    nutritionNextAction = 'Aplica un día del Menú Semanal IA con "+ Aplicar a Hoy" para asegurar tus calorías y proteínas sin improvisar.';
  }

  // Puntaje Global Combinado (45% Nutrición + 40% Entreno + 15% Hidratación/Pasos)
  const waterPct = Math.min(100, Math.round((avgWaterMl / Math.max(1, targetWaterMl)) * 100));
  const stepPct = Math.min(100, Math.round((avgDailySteps / Math.max(1, stepGoal)) * 100));
  const overallScorePct = Math.min(
    100,
    Math.round(nutritionAdherencePct * 0.45 + trainingAdherencePct * 0.40 + (waterPct * 0.5 + stepPct * 0.5) * 0.15)
  );

  // --- 3. DICTAMEN FINAL: "¿QUÉ AVANCE DEBO ESTAR TENIENDO?" ---
  const primaryGoal = goal?.primary ?? 'lose_weight';
  const targetWeightKg = goal?.targetWeightKg ?? currentWeightKg - 5;

  // Comparación de báscula y cintura reales (último registro vs hace ~7 días o inicial)
  const weekWeights = sortedWeights.filter((w) => w.date >= weekStart && w.date <= weekEnd);
  const olderWeights = sortedWeights.filter((w) => w.date < weekStart);
  const currentRefWeight =
    weekWeights.length > 0
      ? weekWeights.reduce((a, b) => a + b.weightKg, 0) / weekWeights.length
      : currentWeightKg;
  const prevRefWeight = olderWeights[0]?.weightKg ?? (sortedWeights.length >= 2 ? sortedWeights[sortedWeights.length - 1]!.weightKg : null);
  const measuredScaleDeltaKg =
    prevRefWeight !== null ? parseFloat((currentRefWeight - prevRefWeight).toFixed(2)) : null;

  const sortedWaists = [...params.measurements]
    .filter((m) => !m.deletedAt && typeof m.waistCm === 'number')
    .sort((a, b) => b.date.localeCompare(a.date));
  const measuredWaistDeltaCm =
    sortedWaists.length >= 2
      ? parseFloat(((sortedWaists[0]!.waistCm || 0) - (sortedWaists[sortedWaists.length - 1]!.waistCm || 0)).toFixed(1))
      : null;

  let goalLabel = 'Pérdida de Grasa y Retención Muscular';
  let idealMin = -0.4;
  let idealMax = -0.75;
  let expectedWaist = '-0.4 a -0.8 cm por semana';
  let expectedStrength =
    'Mantener tus cargas actuales o subir +1 repetición por serie en ejercicios compuestos sin perder técnica (protege el 100% de tu músculo durante el déficit).';
  let expectedBody =
    'Menor inflamación abdominal al despertar, ropa más holgada en cintura y pérdida sostenida del 0.5% al 0.9% de tu peso corporal por semana.';

  if (primaryGoal === 'gain_muscle') {
    goalLabel = 'Hipertrofia y Ganancia Muscular Limpia';
    idealMin = 0.15;
    idealMax = 0.30;
    expectedWaist = 'Estable (±0.2 cm/semana) mientras suben pecho, espalda y piernas';
    expectedStrength =
      'Aumentar +1 a +2 repeticiones o +2.5 kg en ejercicios básicos cada 1–2 semanas y completar entre 12 y 18 series efectivas por grupo muscular.';
    expectedBody =
      'Mayor plenitud muscular (glucógeno), incremento controlado de +0.6 a +1.1 kg por mes sin acumulación excesiva de grasa abdominal.';
  } else if (
    primaryGoal === 'maintain' ||
    primaryGoal === 'recomposition' ||
    primaryGoal === 'improve_fitness' ||
    primaryGoal === 'improve_strength'
  ) {
    goalLabel = 'Recomposición Corporal y Rendimiento';
    idealMin = -0.15;
    idealMax = 0.15;
    expectedWaist = '-0.2 a -0.4 cm por semana con peso estable en báscula';
    expectedStrength =
      'Progresar en repeticiones de calistenia/pesas y mejorar recuperación cardiovascular entre series.';
    expectedBody =
      'Peso corporal estable en báscula pero reducción paulatina de cintura y mayor tono/dureza muscular.';
  } else {
    // Escalar déficit ideal al 0.5% - 0.85% del peso actual
    idealMin = -parseFloat((currentWeightKg * 0.005).toFixed(2));
    idealMax = -parseFloat((currentWeightKg * 0.0085).toFixed(2));
  }

  // Cambio graso estimado según el balance calórico real (7700 kcal ≈ 1 kg tejido adiposo)
  const rawProjectedDelta =
    daysLogged > 0
      ? estimatedWeeklyNetBalanceKcal / 7700
      : ((targetKcal - estimatedTdee) * 7) / 7700;
  const projectedRealWeeklyDeltaKg = parseFloat(
    Math.max(-1.6, Math.min(1.2, rawProjectedDelta)).toFixed(2)
  );

  const idealMidDelta = (idealMin + idealMax) / 2;
  const effectiveWeeklyRate = daysLogged >= 2 ? projectedRealWeeklyDeltaKg : idealMidDelta;
  const expectedWeightEndOfWeekKg = parseFloat((currentWeightKg + effectiveWeeklyRate).toFixed(1));
  const expectedWeightIn4WeeksKg = parseFloat((currentWeightKg + effectiveWeeklyRate * 4).toFixed(1));

  const remainingToGoalKg = Math.abs(currentWeightKg - targetWeightKg);
  const usefulRateAbs = Math.max(0.15, Math.abs(effectiveWeeklyRate));
  const estimatedWeeksToGoal =
    remainingToGoalKg <= 0.3 ? 0 : Math.ceil(remainingToGoalKg / usefulRateAbs);

  // Construir veredicto claro y accionable
  let verdictTitle = 'Vas en Ritmo Óptimo hacia tu Objetivo';
  let verdictLevel: ExpectedProgressBenchmark['verdictLevel'] = 'on_track';
  let verdictParagraph = '';
  const actionChecklist: string[] = [];

  if (daysLogged < 2 && completedSessions === 0) {
    verdictLevel = 'needs_consistency';
    verdictTitle = 'Meta Semanal Lista: Registra tus Días para Medir tu Ritmo Real';
    verdictParagraph = `Según tu perfil (${currentWeightKg} kg → ${targetWeightKg} kg), siguiendo tu plan de ${targetKcal} kcal y ${plannedSessions} entrenos deberías estar avanzando entre ${idealMin} y ${idealMax} kg por semana (${expectedWaist}). Registra al menos 3 días de comidas y tus sesiones para comparar tu velocidad real contra la meta.`;
    actionChecklist.push(`Alcanzar ${targetKcal} kcal y ${targetProteinG}g de proteína diarios.`);
    actionChecklist.push(`Completar ${plannedSessions} sesiones esta semana y pulsar "✅ Finalizar Sesión".`);
    actionChecklist.push('Registrar tu peso en ayunas y medida de cintura al cerrar la semana.');
  } else if (
    (primaryGoal === 'lose_weight' || primaryGoal === 'lose_fat') &&
    measuredScaleDeltaKg !== null &&
    measuredScaleDeltaKg > -0.15 &&
    measuredWaistDeltaCm !== null &&
    measuredWaistDeltaCm <= -0.4
  ) {
    verdictLevel = 'recomposition';
    verdictTitle = '¡Recomposición Corporal Activa! Pierdes Grasa mientras Ganas Tono Muscular';
    verdictParagraph = `Aunque la báscula varió poco (${measuredScaleDeltaKg} kg), tu cintura bajó ${measuredWaistDeltaCm} cm. Al entrenar fuerza/calistenia y consumir ${avgProteinG}g de proteína, tus músculos retienen glucógeno e hidratación intracelular mientras oxidas grasa visceral. Este es el mejor escenario fisiológico posible.`;
    actionChecklist.push('No recortes más calorías todavía: tu recomposición va por excelente camino.');
    actionChecklist.push(trainingNextAction);
  } else if (overallScorePct >= 75) {
    verdictLevel = 'on_track';
    verdictTitle = '¡Avance Sólido! Estás Cumpliendo el Estímulo de Entreno y Nutrición';
    verdictParagraph = `Con tu promedio actual (${avgConsumedKcal || targetKcal} kcal, ${avgProteinG || targetProteinG}g proteína y ${completedSessions}/${plannedSessions} sesiones), debes estar experimentando un cambio real cercano a ${projectedRealWeeklyDeltaKg > 0 ? '+' : ''}${projectedRealWeeklyDeltaKg} kg esta semana (rango ideal de tu plan: ${idealMin} a ${idealMax} kg/sem), proyectando llegar a ~${expectedWeightIn4WeeksKg} kg en 4 semanas.`;
    actionChecklist.push(trainingNextAction);
    actionChecklist.push(nutritionNextAction);
    actionChecklist.push(`Mantener un promedio de ${stepGoal.toLocaleString()} pasos diarios (${(stepGoal * 0.00075).toFixed(1)} km).`);
  } else {
    verdictLevel = 'adjust_plan';
    verdictTitle = 'Avance Más Lento de lo Esperado: Ajustemos Consistencia Esta Semana';
    verdictParagraph = `Deberías estar avanzando entre ${idealMin} y ${idealMax} kg por semana, pero con la adherencia actual (${overallScorePct}%) tu cambio estimado es de ${projectedRealWeeklyDeltaKg > 0 ? '+' : ''}${projectedRealWeeklyDeltaKg} kg/semana. Pequeños ajustes en proteína y sesiones completadas reactivarán de inmediato tu velocidad hacia ${targetWeightKg} kg.`;
    actionChecklist.push(nutritionNextAction);
    actionChecklist.push(trainingNextAction);
    actionChecklist.push(`Asegurar ${(targetWaterMl / 1000).toFixed(1)} L de agua para optimizar rendimiento y saciedad.`);
  }

  const fmtDay = (iso: string) => {
    const [, m, d] = iso.split('-');
    return `${d}/${m}`;
  };

  return {
    weekStart,
    weekEnd,
    weekRangeLabel: `${fmtDay(weekStart)} al ${fmtDay(weekEnd)}`,
    overallScorePct,
    days,
    training: {
      completedSessions,
      plannedSessions,
      adherencePct: trainingAdherencePct,
      totalEffectiveSets,
      totalWorkoutKcal,
      totalSteps,
      totalDistanceKm,
      avgDailySteps,
      stepGoal,
      statusBadge: trainingBadge,
      summaryText: trainingSummary,
      nextWeekAction: trainingNextAction,
    },
    nutrition: {
      daysLogged,
      daysElapsedInWeek: daysElapsedCount,
      daysMetCalorieWindow,
      daysMetProteinGoal,
      adherencePct: nutritionAdherencePct,
      avgConsumedKcal,
      targetKcal,
      avgProteinG,
      targetProteinG,
      proteinPerKg,
      avgWaterMl,
      targetWaterMl,
      estimatedWeeklyNetBalanceKcal,
      statusBadge: nutritionBadge,
      summaryText: nutritionSummary,
      nextWeekAction: nutritionNextAction,
    },
    expectedProgress: {
      goalLabel,
      idealWeeklyWeightDeltaKgMin: idealMin,
      idealWeeklyWeightDeltaKgMax: idealMax,
      projectedRealWeeklyDeltaKg,
      measuredScaleDeltaKg,
      expectedWeeklyWaistDeltaCm: expectedWaist,
      measuredWaistDeltaCm,
      expectedWeightEndOfWeekKg,
      expectedWeightIn4WeeksKg,
      estimatedWeeksToGoal,
      expectedStrengthBenchmark: expectedStrength,
      expectedBodyBenchmark: expectedBody,
      verdictTitle,
      verdictLevel,
      verdictParagraph,
      actionChecklist,
    },
  };
}
