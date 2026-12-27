import React, { useEffect, useMemo, useState } from 'react';
import { useApp } from '../../app/AppContext';
import {
  addDaysIso,
  buildComprehensiveWeeklyReport,
  getIsoWeekMonday,
} from '../../domain/review/weekly-progress-tracker';
import type {
  BodyMeasurementRecord,
  FoodLogRecord,
  ProfileRecord,
  StepLogRecord,
  SymptomLogRecord,
  WaterLogRecord,
  WeeklyReviewRecord,
  WeightLogRecord,
  WorkoutSessionRecord,
} from '../../data/local/schema';

export const ProgressScreen: React.FC = () => {
  const { profile, goal, db, activeUserId, setActiveTab } = useApp();
  const effectiveUserId = profile?.id || activeUserId || 'demo-user-1';
  const todayStr = new Date().toISOString().slice(0, 10);

  // Navegación de semanas (0 = semana actual, -1 = semana pasada, etc.)
  const [weekOffset, setWeekOffset] = useState(0);

  // Datos reales de Dexie
  const [weightLogs, setWeightLogs] = useState<WeightLogRecord[]>([]);
  const [measurements, setMeasurements] = useState<BodyMeasurementRecord[]>([]);
  const [workoutSessions, setWorkoutSessions] = useState<WorkoutSessionRecord[]>([]);
  const [foodLogs, setFoodLogs] = useState<FoodLogRecord[]>([]);
  const [waterLogs, setWaterLogs] = useState<WaterLogRecord[]>([]);
  const [stepLogs, setStepLogs] = useState<StepLogRecord[]>([]);
  const [symptomLogs, setSymptomLogs] = useState<SymptomLogRecord[]>([]);
  const [savedReviews, setSavedReviews] = useState<WeeklyReviewRecord[]>([]);

  // Inputs para nuevos registros biométricos
  const [newWeight, setNewWeight] = useState('');
  const [newWaist, setNewWaist] = useState('');
  const [readiness, setReadiness] = useState<'tired' | 'ok' | 'strong'>('ok');
  const [nightSweats, setNightSweats] = useState<0 | 1 | 2 | 3>(0);
  const [statusFeedbackMsg, setStatusFeedbackMsg] = useState<string | null>(null);

  const loadData = async () => {
    const [w, m, sess, foods, water, steps, symp, revs] = await Promise.all([
      db.weightLogs.toArray(),
      db.bodyMeasurements.toArray(),
      db.workoutSessions.toArray(),
      db.foodLogs.toArray(),
      db.waterLogs.toArray(),
      db.stepLogs.toArray(),
      db.symptomLogs.toArray(),
      db.weeklyReviews.toArray(),
    ]);

    setWeightLogs(w.filter((x) => !x.deletedAt).sort((a, b) => b.date.localeCompare(a.date)));
    setMeasurements(m.filter((x) => !x.deletedAt).sort((a, b) => b.date.localeCompare(a.date)));
    setWorkoutSessions(sess.filter((x) => !x.deletedAt));
    setFoodLogs(foods.filter((x) => !x.deletedAt));
    setWaterLogs(water.filter((x) => !x.deletedAt));
    setStepLogs(steps.filter((x) => !x.deletedAt));
    setSymptomLogs(symp.filter((x) => !x.deletedAt));
    setSavedReviews(
      revs.filter((x) => !x.deletedAt).sort((a, b) => b.weekStart.localeCompare(a.weekStart))
    );
  };

  useEffect(() => {
    loadData();
  }, [profile, db]);

  const fallbackProfile: ProfileRecord = useMemo(
    () =>
      profile ?? {
        id: effectiveUserId,
        userId: effectiveUserId,
        firstName: 'Atleta',
        lastName: 'Evolution',
        birthDate: '1995-06-15',
        sex: 'male',
        heightCm: 172,
        initialWeightKg: 78,
        level: 'intermediate',
        trainingDaysPerWeek: 5,
        dailyActivity: 'moderate',
        avgSleepHours: 7.5,
        avgDailySteps: 8000,
        bmrMethod: 'mifflin_st_jeor',
        role: 'user',
        onboardingCompleted: true,
        createdAt: todayStr,
        updatedAt: todayStr,
        deletedAt: null,
        version: 1,
      },
    [profile, effectiveUserId, todayStr]
  );

  const selectedRefDate = useMemo(() => {
    const currentMonday = getIsoWeekMonday(todayStr);
    return addDaysIso(currentMonday, weekOffset * 7);
  }, [todayStr, weekOffset]);

  const weeklyReport = useMemo(
    () =>
      buildComprehensiveWeeklyReport({
        referenceDate: selectedRefDate,
        todayDate: todayStr,
        profile: fallbackProfile,
        goal,
        workoutSessions,
        foodLogs,
        waterLogs,
        stepLogs,
        weightLogs,
        measurements,
        symptoms: symptomLogs,
      }),
    [
      selectedRefDate,
      todayStr,
      fallbackProfile,
      goal,
      workoutSessions,
      foodLogs,
      waterLogs,
      stepLogs,
      weightLogs,
      measurements,
      symptomLogs,
    ]
  );

  const flashMsg = (msg: string) => {
    setStatusFeedbackMsg(msg);
    setTimeout(() => setStatusFeedbackMsg(null), 4000);
  };

  const handleSaveWeight = async () => {
    if (!newWeight) return;
    const val = parseFloat(newWeight);
    if (isNaN(val) || val <= 0) return;

    const now = new Date().toISOString();
    await db.weightLogs.put({
      id: crypto.randomUUID(),
      userId: effectiveUserId,
      date: todayStr,
      time: new Date().toTimeString().slice(0, 5),
      weightKg: val,
      note: 'Registro manual en ayunas',
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
      version: 1,
    });

    setNewWeight('');
    await loadData();
    flashMsg(`✓ Peso de ${val} kg guardado y actualizado en tu proyección semanal.`);
  };

  const handleSaveWaist = async () => {
    if (!newWaist) return;
    const val = parseFloat(newWaist);
    if (isNaN(val) || val <= 0) return;

    const now = new Date().toISOString();
    await db.bodyMeasurements.put({
      id: crypto.randomUUID(),
      userId: effectiveUserId,
      date: todayStr,
      waistCm: val,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
      version: 1,
    });

    setNewWaist('');
    await loadData();
    flashMsg(`✓ Cintura de ${val} cm registrada para control de recomposición.`);
  };

  const handleSaveSymptoms = async () => {
    const now = new Date().toISOString();
    await db.symptomLogs.put({
      id: crypto.randomUUID(),
      userId: effectiveUserId,
      date: todayStr,
      readiness,
      nightSweats,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
      version: 1,
    });
    await loadData();
    flashMsg('✓ Estado de recuperación diario guardado.');
  };

  // Guardar o actualizar el corte semanal oficial en db.weeklyReviews
  const handleSaveWeeklySnapshot = async () => {
    const now = new Date().toISOString();
    const latestWeightVal = weightLogs[0]?.weightKg ?? fallbackProfile.initialWeightKg;
    const existing = savedReviews.find((r) => r.weekStart === weeklyReport.weekStart);

    const record: WeeklyReviewRecord = {
      id: existing?.id || `week_${weeklyReport.weekStart}`,
      userId: effectiveUserId,
      weekStart: weeklyReport.weekStart,
      avgWeightKg: latestWeightVal,
      weightDeltaKg: weeklyReport.expectedProgress.projectedRealWeeklyDeltaKg,
      waistDeltaCm: weeklyReport.expectedProgress.measuredWaistDeltaCm ?? undefined,
      adherencePct: weeklyReport.overallScorePct,
      recommendation: `${weeklyReport.expectedProgress.verdictTitle} — Entreno: ${weeklyReport.training.completedSessions}/${weeklyReport.training.plannedSessions} sesiones (${weeklyReport.training.adherencePct}%) • Nutrición: ${weeklyReport.nutrition.avgConsumedKcal} kcal, ${weeklyReport.nutrition.avgProteinG}g P (${weeklyReport.nutrition.adherencePct}%).`,
      adjustments: weeklyReport.expectedProgress.actionChecklist,
      createdAt: existing?.createdAt || now,
      updatedAt: now,
      deletedAt: null,
      version: (existing?.version || 0) + 1,
    };

    await db.weeklyReviews.put(record);
    await loadData();
    flashMsg(
      `✓ Registro Semanal (${weeklyReport.weekRangeLabel}) guardado en tu bitácora histórica.`
    );
  };

  // Copiar resumen ejecutivo semanal para WhatsApp o entrenador
  const handleCopyWeeklySummary = async () => {
    const ep = weeklyReport.expectedProgress;
    const tr = weeklyReport.training;
    const nu = weeklyReport.nutrition;
    const text = [
      `📊 REPORTE SEMANAL FITNESS EVOLUTION (${weeklyReport.weekRangeLabel})`,
      `Puntaje Global: ${weeklyReport.overallScorePct}%`,
      `━━━━━━━━━━━━━━━━━━━━━━`,
      `🏋️ ENTRENAMIENTO (${tr.adherencePct}% - ${tr.statusBadge}):`,
      `• Sesiones: ${tr.completedSessions}/${tr.plannedSessions} (${tr.totalEffectiveSets} series • +${tr.totalWorkoutKcal} kcal)`,
      `• Caminata: ${tr.totalSteps.toLocaleString()} pasos (${tr.totalDistanceKm} km)`,
      ``,
      `🥗 NUTRICIÓN (${nu.adherencePct}% - ${nu.statusBadge}):`,
      `• Días registrados: ${nu.daysLogged}/${nu.daysElapsedInWeek}`,
      `• Promedio: ${nu.avgConsumedKcal} kcal (meta ${nu.targetKcal}) • ${nu.avgProteinG}g proteína (${nu.proteinPerKg} g/kg)`,
      ``,
      `🎯 AVANCE QUE DEBO ESTAR TENIENDO:`,
      `• Ritmo ideal del plan: ${ep.idealWeeklyWeightDeltaKgMin} a ${ep.idealWeeklyWeightDeltaKgMax} kg/semana (${ep.expectedWeeklyWaistDeltaCm})`,
      `• Ritmo proyectado según mi semana: ${ep.projectedRealWeeklyDeltaKg > 0 ? '+' : ''}${ep.projectedRealWeeklyDeltaKg} kg/sem`,
      `• Proyección en 4 semanas: ~${ep.expectedWeightIn4WeeksKg} kg`,
      `• Dictamen: ${ep.verdictTitle}`,
    ].join('\n');

    try {
      await navigator.clipboard.writeText(text);
      flashMsg('✓ Reporte semanal copiado al portapapeles (listo para pegar en WhatsApp).');
    } catch {
      flashMsg('No se pudo copiar automáticamente al portapapeles.');
    }
  };

  const exportCsv = () => {
    let csv = 'Fecha,Categoria,Indicador,Valor,Unidad\n';
    weightLogs.forEach((w) => {
      csv += `${w.date},Biometria,Peso,${w.weightKg},kg\n`;
    });
    measurements.forEach((m) => {
      if (m.waistCm) csv += `${m.date},Biometria,Cintura,${m.waistCm},cm\n`;
    });
    savedReviews.forEach((r) => {
      csv += `${r.weekStart},Corte_Semanal,Adherencia_Global,${r.adherencePct ?? 0},%\n`;
      if (r.weightDeltaKg !== undefined) {
        csv += `${r.weekStart},Corte_Semanal,Cambio_Proyectado,${r.weightDeltaKg},kg/sem\n`;
      }
    });

    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `fitness-evolution-progreso-semanal-${todayStr}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const latestWeight = weightLogs[0]?.weightKg ?? fallbackProfile.initialWeightKg;
  const weightDiffFromStart = parseFloat(
    (latestWeight - fallbackProfile.initialWeightKg).toFixed(1)
  );
  const remainingWeight = goal ? Math.abs(latestWeight - goal.targetWeightKg) : 0;
  const ep = weeklyReport.expectedProgress;

  return (
    <div className="space-y-6 pb-20 md:pb-6 animate-fade-in">
      {/* 1. ENCABEZADO Y NAVEGADOR DE SEMANAS */}
      <div className="bg-slate-900 border border-slate-800 p-5 sm:p-6 rounded-2xl shadow-xl flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <span className="text-xs text-emerald-400 font-bold uppercase tracking-wider">
            AUDITORÍA SEMANAL • ENTRENO + NUTRICIÓN + PROYECCIÓN
          </span>
          <h1 className="text-2xl font-extrabold text-white mt-1">
            Registro Semanal y Avance Esperado
          </h1>
          <p className="text-xs text-slate-400 mt-0.5">
            Evalúa si estás progresando en fuerza y dieta, y conoce con exactitud qué resultados debes estar teniendo.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Selector de Semana */}
          <div className="flex items-center bg-slate-800/90 border border-slate-700 rounded-xl p-1">
            <button
              type="button"
              onClick={() => setWeekOffset((prev) => prev - 1)}
              className="px-2.5 py-1.5 rounded-lg text-xs font-bold text-slate-300 hover:text-white hover:bg-slate-700 transition-colors"
              title="Ver semana anterior"
            >
              ◀
            </button>
            <span className="px-3 text-xs font-bold text-white font-mono whitespace-nowrap">
              {weekOffset === 0 ? 'Esta Semana' : `Semana ${weekOffset}`}: {weeklyReport.weekRangeLabel}
            </span>
            <button
              type="button"
              onClick={() => setWeekOffset((prev) => Math.min(0, prev + 1))}
              disabled={weekOffset >= 0}
              className="px-2.5 py-1.5 rounded-lg text-xs font-bold text-slate-300 hover:text-white hover:bg-slate-700 disabled:opacity-30 transition-colors"
              title="Semana siguiente"
            >
              ▶
            </button>
          </div>

          <button
            type="button"
            onClick={handleCopyWeeklySummary}
            className="px-3.5 py-2 bg-slate-800 hover:bg-slate-700 text-emerald-300 border border-emerald-500/30 font-bold text-xs rounded-xl transition-colors"
          >
            📋 Copiar Resumen
          </button>

          <button
            type="button"
            onClick={exportCsv}
            className="px-3.5 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 font-semibold text-xs rounded-xl transition-colors"
          >
            📥 CSV
          </button>
        </div>
      </div>

      {statusFeedbackMsg && (
        <div className="p-3.5 bg-emerald-950/70 border border-emerald-500 text-emerald-300 text-xs font-bold rounded-xl animate-fade-in">
          {statusFeedbackMsg}
        </div>
      )}

      {/* 2. MAPA VISUAL DE LOS 7 DÍAS DE LA SEMANA (LUNES A DOMINGO) */}
      <div className="bg-slate-900 border border-slate-800 p-5 rounded-2xl shadow-xl space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-800 pb-3">
          <div>
            <h2 className="text-base font-bold text-white">
              Mapa Diario de Cumplimiento ({weeklyReport.weekRangeLabel})
            </h2>
            <p className="text-xs text-slate-400">
              Vista combinada día por día de tus sesiones de entrenamiento, pasos y calorías/proteínas registradas.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-xs text-slate-400">Puntaje Semanal:</span>
            <span className="text-lg font-black font-mono px-3 py-1 rounded-xl bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
              {weeklyReport.overallScorePct}%
            </span>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5">
          {weeklyReport.days.map((d) => {
            const borderStyle = d.isToday
              ? 'border-emerald-400 ring-1 ring-emerald-400/40 bg-emerald-950/20'
              : d.status === 'optimal'
              ? 'border-emerald-500/40 bg-emerald-950/15'
              : d.status === 'partial'
              ? 'border-amber-500/40 bg-amber-950/15'
              : 'border-slate-800 bg-slate-800/40';

            return (
              <div
                key={d.date}
                className={`p-3 rounded-xl border flex flex-col justify-between space-y-2 transition-all ${borderStyle}`}
              >
                <div className="flex items-center justify-between">
                  <div>
                    <span className="text-xs font-extrabold text-white">{d.dayShort}</span>
                    <span className="text-[10px] text-slate-400 block font-mono">
                      {d.date.slice(8, 10)}/{d.date.slice(5, 7)}
                    </span>
                  </div>
                  <span className="text-sm" title={`Estado: ${d.status}`}>
                    {d.status === 'optimal'
                      ? '🟢'
                      : d.status === 'partial'
                      ? '🟡'
                      : d.isFuture
                      ? '⏳'
                      : '⚪'}
                  </span>
                </div>

                <div className="space-y-1 text-[11px] font-mono border-t border-slate-800/80 pt-2">
                  <div className="flex items-center justify-between">
                    <span className="text-slate-400">🏋️</span>
                    <span className={d.workoutsCompleted > 0 ? 'text-emerald-400 font-bold' : 'text-slate-500'}>
                      {d.workoutsCompleted > 0 ? `${d.setsCompleted} series` : '—'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-slate-400">🥗</span>
                    <span className={d.consumedKcal > 0 ? 'text-cyan-300 font-bold' : 'text-slate-500'}>
                      {d.consumedKcal > 0 ? `${d.consumedKcal} kcal` : '—'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-slate-400">🥩</span>
                    <span className={d.consumedProteinG > 0 ? 'text-amber-300 font-bold' : 'text-slate-500'}>
                      {d.consumedProteinG > 0 ? `${d.consumedProteinG}g P` : '—'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-slate-400">🚶</span>
                    <span className={d.steps > 0 ? 'text-purple-300 font-bold' : 'text-slate-500'}>
                      {d.steps > 0 ? `${d.distanceKm} km` : '—'}
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* 3. EVALUACIÓN DUAL: AVANCE EN ENTRENAMIENTO VS. AVANCE EN NUTRICIÓN */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Pilar A: Avance Semanal en Entrenamiento */}
        <div className="bg-slate-900 border border-emerald-500/25 p-5 sm:p-6 rounded-2xl shadow-xl flex flex-col justify-between space-y-4">
          <div className="space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div>
                <span className="text-[10px] uppercase font-bold tracking-wider text-emerald-400">
                  PILAR 1 • FUERZA, CALISTENIA Y MOVIMIENTO
                </span>
                <h3 className="text-lg font-extrabold text-white mt-0.5">
                  🏋️ Avance Semanal en Entrenamiento
                </h3>
              </div>
              <span className="text-[11px] font-bold px-2.5 py-1 rounded-xl bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 whitespace-nowrap">
                {weeklyReport.training.statusBadge}
              </span>
            </div>

            <div>
              <div className="flex justify-between text-xs mb-1">
                <span className="text-slate-300 font-semibold">
                  Cumplimiento de Sesiones ({weeklyReport.training.completedSessions} /{' '}
                  {weeklyReport.training.plannedSessions})
                </span>
                <span className="font-mono font-bold text-emerald-400">
                  {weeklyReport.training.adherencePct}%
                </span>
              </div>
              <div className="w-full bg-slate-800 h-2.5 rounded-full overflow-hidden">
                <div
                  className="bg-emerald-500 h-full rounded-full transition-all duration-500"
                  style={{ width: `${weeklyReport.training.adherencePct}%` }}
                />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="bg-slate-800/60 border border-slate-800 p-2.5 rounded-xl">
                <span className="text-[10px] text-slate-400 block uppercase">Series Totales</span>
                <span className="text-base font-extrabold text-white font-mono">
                  {weeklyReport.training.totalEffectiveSets}
                </span>
              </div>
              <div className="bg-slate-800/60 border border-slate-800 p-2.5 rounded-xl">
                <span className="text-[10px] text-slate-400 block uppercase">Kcal Entreno</span>
                <span className="text-base font-extrabold text-amber-300 font-mono">
                  +{weeklyReport.training.totalWorkoutKcal}
                </span>
              </div>
              <div className="bg-slate-800/60 border border-slate-800 p-2.5 rounded-xl">
                <span className="text-[10px] text-slate-400 block uppercase">Caminata Sem.</span>
                <span className="text-base font-extrabold text-purple-300 font-mono">
                  {weeklyReport.training.totalDistanceKm} km
                </span>
              </div>
            </div>

            <p className="text-xs text-slate-300 leading-relaxed bg-slate-800/40 p-3 rounded-xl border border-slate-800">
              {weeklyReport.training.summaryText}
            </p>
          </div>

          <div className="pt-3 border-t border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <span className="text-[11px] text-emerald-300 font-medium">
              ⚡ {weeklyReport.training.nextWeekAction}
            </span>
            <button
              type="button"
              onClick={() => setActiveTab('training')}
              className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-emerald-500 hover:text-slate-950 text-emerald-300 text-xs font-bold transition-colors whitespace-nowrap self-start sm:self-auto"
            >
              Ir a Entreno →
            </button>
          </div>
        </div>

        {/* Pilar B: Avance Semanal en Nutrición */}
        <div className="bg-slate-900 border border-cyan-500/25 p-5 sm:p-6 rounded-2xl shadow-xl flex flex-col justify-between space-y-4">
          <div className="space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div>
                <span className="text-[10px] uppercase font-bold tracking-wider text-cyan-400">
                  PILAR 2 • CALORÍAS, PROTEÍNA E HIDRATACIÓN
                </span>
                <h3 className="text-lg font-extrabold text-white mt-0.5">
                  🥗 Avance Semanal en Nutrición
                </h3>
              </div>
              <span className="text-[11px] font-bold px-2.5 py-1 rounded-xl bg-cyan-500/15 text-cyan-300 border border-cyan-500/30 whitespace-nowrap">
                {weeklyReport.nutrition.statusBadge}
              </span>
            </div>

            <div>
              <div className="flex justify-between text-xs mb-1">
                <span className="text-slate-300 font-semibold">
                  Consistencia y Precisión ({weeklyReport.nutrition.daysLogged}/
                  {weeklyReport.nutrition.daysElapsedInWeek} días registrados)
                </span>
                <span className="font-mono font-bold text-cyan-400">
                  {weeklyReport.nutrition.adherencePct}%
                </span>
              </div>
              <div className="w-full bg-slate-800 h-2.5 rounded-full overflow-hidden">
                <div
                  className="bg-cyan-400 h-full rounded-full transition-all duration-500"
                  style={{ width: `${weeklyReport.nutrition.adherencePct}%` }}
                />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="bg-slate-800/60 border border-slate-800 p-2.5 rounded-xl">
                <span className="text-[10px] text-slate-400 block uppercase">Prom. Kcal/Día</span>
                <span className="text-base font-extrabold text-emerald-400 font-mono">
                  {weeklyReport.nutrition.avgConsumedKcal || '—'}
                </span>
                <span className="text-[9px] text-slate-500 block">
                  Meta: {weeklyReport.nutrition.targetKcal}
                </span>
              </div>
              <div className="bg-slate-800/60 border border-slate-800 p-2.5 rounded-xl">
                <span className="text-[10px] text-slate-400 block uppercase">Prom. Proteína</span>
                <span className="text-base font-extrabold text-cyan-300 font-mono">
                  {weeklyReport.nutrition.avgProteinG}g
                </span>
                <span className="text-[9px] text-slate-500 block">
                  {weeklyReport.nutrition.proteinPerKg} g/kg
                </span>
              </div>
              <div className="bg-slate-800/60 border border-slate-800 p-2.5 rounded-xl">
                <span className="text-[10px] text-slate-400 block uppercase">Balance Sem.</span>
                <span className="text-base font-extrabold text-amber-300 font-mono">
                  {weeklyReport.nutrition.estimatedWeeklyNetBalanceKcal > 0 ? '+' : ''}
                  {weeklyReport.nutrition.estimatedWeeklyNetBalanceKcal}
                </span>
                <span className="text-[9px] text-slate-500 block">kcal netas</span>
              </div>
            </div>

            <p className="text-xs text-slate-300 leading-relaxed bg-slate-800/40 p-3 rounded-xl border border-slate-800">
              {weeklyReport.nutrition.summaryText}
            </p>
          </div>

          <div className="pt-3 border-t border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <span className="text-[11px] text-cyan-300 font-medium">
              🎯 {weeklyReport.nutrition.nextWeekAction}
            </span>
            <button
              type="button"
              onClick={() => setActiveTab('nutrition')}
              className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-cyan-500 hover:text-slate-950 text-cyan-300 text-xs font-bold transition-colors whitespace-nowrap self-start sm:self-auto"
            >
              Ir a Nutrición →
            </button>
          </div>
        </div>
      </div>

      {/* 4. DICTAMEN FINAL: "¿QUÉ AVANCE DEBO ESTAR TENIENDO?" */}
      <div className="bg-gradient-to-br from-emerald-950/50 via-slate-900 to-slate-950 border-2 border-emerald-500/40 p-5 sm:p-7 rounded-3xl shadow-2xl space-y-5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-800 pb-4">
          <div>
            <span className="text-[11px] uppercase tracking-widest font-extrabold px-2.5 py-1 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
              🎯 DICTAMEN FISIOLÓGICO FINAL • {ep.goalLabel.toUpperCase()}
            </span>
            <h2 className="text-xl sm:text-2xl font-black text-white mt-2">
              ¿Qué Avance Debo Estar Teniendo Esta Semana?
            </h2>
            <p className="text-xs sm:text-sm text-emerald-300 font-bold mt-1">{ep.verdictTitle}</p>
          </div>

          <button
            type="button"
            onClick={handleSaveWeeklySnapshot}
            className="px-5 py-3 bg-gradient-to-r from-emerald-500 to-teal-400 hover:from-emerald-400 hover:to-teal-300 text-slate-950 font-black text-xs rounded-xl shadow-lg shadow-emerald-500/20 transition-transform active:scale-95 whitespace-nowrap self-start md:self-auto"
          >
            💾 Guardar Corte Semanal en Historial
          </button>
        </div>

        {/* 4 Indicadores Cuantitativos de Avance Esperado vs Real */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="bg-slate-900/90 border border-slate-800 p-4 rounded-2xl">
            <span className="text-[10px] text-slate-400 uppercase font-bold block">
              1. Ritmo Ideal de tu Plan
            </span>
            <span className="text-xl font-black text-emerald-400 font-mono block mt-1">
              {ep.idealWeeklyWeightDeltaKgMin > 0 ? '+' : ''}
              {ep.idealWeeklyWeightDeltaKgMin} a {ep.idealWeeklyWeightDeltaKgMax > 0 ? '+' : ''}
              {ep.idealWeeklyWeightDeltaKgMax} kg
            </span>
            <span className="text-[11px] text-slate-400 mt-1 block">
              Por cada semana cumplida al 100%
            </span>
          </div>

          <div className="bg-slate-900/90 border border-cyan-500/30 p-4 rounded-2xl">
            <span className="text-[10px] text-cyan-300 uppercase font-bold block">
              2. Tu Avance Estimado Hoy
            </span>
            <span className="text-xl font-black text-white font-mono block mt-1">
              {ep.projectedRealWeeklyDeltaKg > 0 ? '+' : ''}
              {ep.projectedRealWeeklyDeltaKg} kg / sem
            </span>
            <span className="text-[11px] text-slate-400 mt-1 block">
              {ep.measuredScaleDeltaKg !== null
                ? `Báscula registrada: ${ep.measuredScaleDeltaKg > 0 ? '+' : ''}${ep.measuredScaleDeltaKg} kg`
                : 'Según tus calorías y entrenos reales'}
            </span>
          </div>

          <div className="bg-slate-900/90 border border-amber-500/30 p-4 rounded-2xl">
            <span className="text-[10px] text-amber-300 uppercase font-bold block">
              3. Peso Esperado (1 y 4 Sem.)
            </span>
            <span className="text-xl font-black text-amber-300 font-mono block mt-1">
              {ep.expectedWeightEndOfWeekKg} kg → {ep.expectedWeightIn4WeeksKg} kg
            </span>
            <span className="text-[11px] text-slate-400 mt-1 block">
              {ep.estimatedWeeksToGoal !== null && ep.estimatedWeeksToGoal > 0
                ? `Meta final (${goal?.targetWeightKg ?? '—'} kg) en ~${ep.estimatedWeeksToGoal} semanas`
                : 'En rango de peso objetivo'}
            </span>
          </div>

          <div className="bg-slate-900/90 border border-purple-500/30 p-4 rounded-2xl">
            <span className="text-[10px] text-purple-300 uppercase font-bold block">
              4. Cintura Esperada / Sem.
            </span>
            <span className="text-base font-black text-purple-300 block mt-1 leading-snug">
              {ep.expectedWeeklyWaistDeltaCm}
            </span>
            <span className="text-[11px] text-slate-400 mt-1 block">
              {ep.measuredWaistDeltaCm !== null
                ? `Cambio medido: ${ep.measuredWaistDeltaCm > 0 ? '+' : ''}${ep.measuredWaistDeltaCm} cm`
                : 'Registra cintura 1 vez por semana'}
            </span>
          </div>
        </div>

        {/* Explicación Detallada de Lo que Debes Sentir y Ver en Fuerza y Cuerpo */}
        <div className="p-4 bg-slate-900/95 border border-slate-800 rounded-2xl text-xs sm:text-sm text-slate-200 leading-relaxed">
          {ep.verdictParagraph}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
          <div className="p-4 rounded-2xl bg-slate-900/80 border border-slate-800 space-y-1.5">
            <div className="font-extrabold text-emerald-400 uppercase text-[11px]">
              💪 Avance que debes notar en Gimnasio / Calistenia
            </div>
            <p className="text-slate-300 leading-relaxed">{ep.expectedStrengthBenchmark}</p>
          </div>

          <div className="p-4 rounded-2xl bg-slate-900/80 border border-slate-800 space-y-1.5">
            <div className="font-extrabold text-cyan-400 uppercase text-[11px]">
              🪞 Avance que debes notar en Composición Corporal
            </div>
            <p className="text-slate-300 leading-relaxed">{ep.expectedBodyBenchmark}</p>
          </div>
        </div>

        {/* Plan de Acción Puntual para la Próxima Semana */}
        <div className="p-4 rounded-2xl bg-emerald-950/30 border border-emerald-500/30 space-y-2">
          <span className="text-xs font-extrabold text-emerald-300 uppercase tracking-wider block">
            ✅ Tus 3 Prioridades Clave para Asegurar este Avance:
          </span>
          <ul className="space-y-1.5 text-xs text-slate-200">
            {ep.actionChecklist.map((item, idx) => (
              <li key={idx} className="flex items-start gap-2">
                <span className="text-emerald-400 font-bold">{idx + 1}.</span>
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>

      {/* 5. BITÁCORA HISTÓRICA DE REGISTROS SEMANALES GUARDADOS */}
      <div className="bg-slate-900 border border-slate-800 p-5 sm:p-6 rounded-2xl shadow-xl space-y-4">
        <div className="flex items-center justify-between border-b border-slate-800 pb-3">
          <div>
            <h3 className="text-base font-bold text-white flex items-center gap-2">
              <span>🗂️</span> Bitácora de Cortes Semanales Guardados ({savedReviews.length})
            </h3>
            <p className="text-xs text-slate-400">
              Guarda tu cierre cada domingo para comparar tu evolución real semana tras semana.
            </p>
          </div>
        </div>

        {savedReviews.length === 0 ? (
          <div className="text-center py-6 text-xs text-slate-400 bg-slate-800/30 rounded-xl border border-slate-800">
            Aún no has guardado cortes semanales en el historial. Pulsa{' '}
            <strong className="text-emerald-400">&quot;💾 Guardar Corte Semanal en Historial&quot;</strong>{' '}
            arriba para archivar el diagnóstico de esta semana.
          </div>
        ) : (
          <div className="space-y-2.5">
            {savedReviews.map((rev) => (
              <div
                key={rev.id}
                className="p-4 rounded-xl bg-slate-800/50 border border-slate-800 flex flex-col md:flex-row md:items-center justify-between gap-3 text-xs"
              >
                <div className="space-y-1 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono font-extrabold text-emerald-400 bg-emerald-500/10 px-2.5 py-0.5 rounded-lg border border-emerald-500/30">
                      Semana del {rev.weekStart}
                    </span>
                    <span className="font-bold text-white">
                      Peso ref: {rev.avgWeightKg ?? '—'} kg
                    </span>
                    {rev.weightDeltaKg !== undefined && (
                      <span className="font-mono text-cyan-300">
                        ({rev.weightDeltaKg > 0 ? '+' : ''}
                        {rev.weightDeltaKg} kg/sem proyectado)
                      </span>
                    )}
                  </div>
                  <p className="text-slate-300 leading-relaxed">{rev.recommendation}</p>
                </div>

                <div className="flex items-center gap-2 self-start md:self-center">
                  <span className="px-3 py-1.5 rounded-xl bg-slate-900 border border-slate-700 font-mono font-black text-emerald-400">
                    {rev.adherencePct ?? 0}% adherencia
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* 6. TARJETAS DE PESO, MEDIDAS CORPORALES Y RECUPERACIÓN */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="bg-slate-900 border border-slate-800 p-4 rounded-xl text-center">
          <div className="text-[10px] text-slate-400 uppercase">Peso Actual</div>
          <div className="text-2xl font-bold text-white mt-1">{latestWeight} kg</div>
          <div className="text-[10px] text-slate-500">
            Inicial: {fallbackProfile.initialWeightKg} kg
          </div>
        </div>
        <div className="bg-slate-900 border border-slate-800 p-4 rounded-xl text-center">
          <div className="text-[10px] text-emerald-400 uppercase font-bold">Cambio Acumulado</div>
          <div className="text-2xl font-bold text-emerald-400 mt-1">
            {weightDiffFromStart > 0 ? '+' : ''}
            {weightDiffFromStart.toFixed(1)} kg
          </div>
          <div className="text-[10px] text-slate-500">Desde el inicio</div>
        </div>
        <div className="bg-slate-900 border border-slate-800 p-4 rounded-xl text-center">
          <div className="text-[10px] text-slate-400 uppercase">Distancia a Meta</div>
          <div className="text-2xl font-bold text-amber-400 mt-1">
            {remainingWeight.toFixed(1)} kg
          </div>
          <div className="text-[10px] text-slate-500">Objetivo: {goal?.targetWeightKg} kg</div>
        </div>
        <div className="bg-slate-900 border border-slate-800 p-4 rounded-xl text-center">
          <div className="text-[10px] text-slate-400 uppercase">Última Cintura</div>
          <div className="text-2xl font-bold text-purple-300 mt-1">
            {measurements[0]?.waistCm ? `${measurements[0].waistCm} cm` : '—'}
          </div>
          <div className="text-[10px] text-slate-500">Indicador visceral</div>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Registro de Peso */}
        <div className="bg-slate-900 border border-slate-800 p-5 rounded-2xl shadow-xl space-y-4">
          <h3 className="text-base font-bold text-white flex items-center gap-2">
            <span>⚖️</span> Registrar Peso Corporal en Ayunas
          </h3>
          <div className="flex gap-2">
            <input
              type="number"
              step="0.1"
              placeholder="Ej. 77.4"
              value={newWeight}
              onChange={(e) => setNewWeight(e.target.value)}
              className="flex-1 bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-sm text-white"
            />
            <button
              onClick={handleSaveWeight}
              className="px-4 py-2 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold text-xs rounded-xl transition-all"
            >
              Guardar Peso
            </button>
          </div>
          <p className="text-[11px] text-slate-400 leading-relaxed">
            Pésate 3 a 4 veces por semana al despertar. El motor semanal filtra fluctuaciones de líquido para evaluar tu tendencia real.
          </p>
        </div>

        {/* Registro de Cintura */}
        <div className="bg-slate-900 border border-slate-800 p-5 rounded-2xl shadow-xl space-y-4">
          <h3 className="text-base font-bold text-white flex items-center gap-2">
            <span>📏</span> Registrar Circunferencia de Cintura
          </h3>
          <div className="flex gap-2">
            <input
              type="number"
              step="0.5"
              placeholder="Ej. 86.5"
              value={newWaist}
              onChange={(e) => setNewWaist(e.target.value)}
              className="flex-1 bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-sm text-white"
            />
            <button
              onClick={handleSaveWaist}
              className="px-4 py-2 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold text-xs rounded-xl transition-all"
            >
              Guardar Cintura
            </button>
          </div>
          <p className="text-[11px] text-slate-400 leading-relaxed">
            Si ganas músculo mientras quemas grasa, la báscula puede mantenerse estable pero la cintura bajará entre 0.4 y 0.8 cm por semana.
          </p>
        </div>
      </div>

      {/* Check-in Diario de Recuperación */}
      <div className="bg-slate-900 border border-slate-800 p-5 sm:p-6 rounded-2xl shadow-xl space-y-4">
        <div>
          <h3 className="text-base font-bold text-white flex items-center gap-2">
            <span>🧘</span> Check-in de Energía y Recuperación Muscular
          </h3>
          <p className="text-xs text-slate-400 mt-0.5">
            Permite detectar fatiga acumulada para sugerir semana de descarga cuando sea necesario.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="text-xs text-slate-300 font-semibold block mb-2">
              Nivel de energía / disposición hoy:
            </label>
            <div className="grid grid-cols-3 gap-2">
              <button
                onClick={() => setReadiness('tired')}
                className={`p-3 rounded-xl border text-center transition-all ${
                  readiness === 'tired'
                    ? 'bg-rose-950/40 border-rose-500 text-white font-bold'
                    : 'bg-slate-800 border-slate-700 text-slate-400'
                }`}
              >
                <div className="text-2xl">😫</div>
                <div className="text-[10px] mt-1 font-semibold">AGOTADO</div>
              </button>
              <button
                onClick={() => setReadiness('ok')}
                className={`p-3 rounded-xl border text-center transition-all ${
                  readiness === 'ok'
                    ? 'bg-amber-950/40 border-amber-500 text-white font-bold'
                    : 'bg-slate-800 border-slate-700 text-slate-400'
                }`}
              >
                <div className="text-2xl">😐</div>
                <div className="text-[10px] mt-1 font-semibold">NORMAL</div>
              </button>
              <button
                onClick={() => setReadiness('strong')}
                className={`p-3 rounded-xl border text-center transition-all ${
                  readiness === 'strong'
                    ? 'bg-emerald-950/40 border-emerald-500 text-white font-bold'
                    : 'bg-slate-800 border-slate-700 text-slate-400'
                }`}
              >
                <div className="text-2xl">💪</div>
                <div className="text-[10px] mt-1 font-semibold">MÁQUINA</div>
              </button>
            </div>
          </div>

          <div>
            <label className="text-xs text-slate-300 font-semibold block mb-2">
              Episodios de sudoración nocturna anormal:
            </label>
            <div className="grid grid-cols-4 gap-2">
              {([0, 1, 2, 3] as const).map((val) => (
                <button
                  key={val}
                  onClick={() => setNightSweats(val)}
                  className={`py-2.5 rounded-xl border text-xs font-bold transition-all ${
                    nightSweats === val
                      ? 'bg-cyan-500 text-slate-950 shadow'
                      : 'bg-slate-800 border-slate-700 text-slate-400'
                  }`}
                >
                  {val === 0 ? 'Ninguno' : `${val} vez`}
                </button>
              ))}
            </div>
          </div>
        </div>

        <button
          onClick={handleSaveSymptoms}
          className="px-5 py-2.5 bg-slate-800 hover:bg-slate-700 text-white font-bold text-xs rounded-xl border border-slate-700 transition-colors"
        >
          Guardar Estado de Recuperación
        </button>
      </div>
    </div>
  );
};
