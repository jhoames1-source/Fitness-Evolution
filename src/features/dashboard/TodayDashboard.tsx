import React, { useEffect, useState } from 'react';
import { useApp } from '../../app/AppContext';
import type {
  FoodLogRecord,
  WaterLogRecord,
  StepLogRecord,
  WorkoutSessionRecord,
} from '../../data/local/schema';
import { generateSmartAlerts } from '../../domain/alerts/engine';
import { waterTargetMl } from '../../domain/calc/energy';
import {
  evaluateFastingStatus,
  FastingState,
  FASTING_PROTOCOLS,
  FastingProtocolId,
} from '../../domain/nutrition/fasting';

const DEFAULT_FASTING_STATE: FastingState = {
  protocol: '16:8',
  isActive: false,
  startedAt: null,
  completedFasts: 0,
};

export const TodayDashboard: React.FC = () => {
  const { profile, goal, db, setActiveTab, setIsMayaOpen } = useApp();
  const todayStr = new Date().toISOString().slice(0, 10);

  const [waterLogs, setWaterLogs] = useState<WaterLogRecord[]>([]);
  const [foodLogs, setFoodLogs] = useState<FoodLogRecord[]>([]);
  const [stepLog, setStepLog] = useState<StepLogRecord | null>(null);
  const [todaySessions, setTodaySessions] = useState<WorkoutSessionRecord[]>([]);
  const [fastingState, setFastingState] = useState<FastingState>(DEFAULT_FASTING_STATE);
  const [nowTick, setNowTick] = useState<number>(() => Date.now());
  const [isAddingWater, setIsAddingWater] = useState(false);

  const loadDailyData = async () => {
    if (!profile) return;
    const [w, f, s, sessions, fastMeta] = await Promise.all([
      db.waterLogs.where('date').equals(todayStr).toArray(),
      db.foodLogs.where('date').equals(todayStr).toArray(),
      db.stepLogs.where('date').equals(todayStr).first(),
      db.workoutSessions.where('date').equals(todayStr).toArray(),
      db.meta.get('fasting_state'),
    ]);

    setWaterLogs(w.filter((x) => !x.deletedAt));
    setFoodLogs(f.filter((x) => !x.deletedAt));
    setStepLog(s && !s.deletedAt ? s : null);
    setTodaySessions(sessions.filter((x) => !x.deletedAt && x.status === 'completed'));

    if (fastMeta?.value) {
      try {
        setFastingState(JSON.parse(fastMeta.value));
      } catch {
        setFastingState(DEFAULT_FASTING_STATE);
      }
    }
  };

  useEffect(() => {
    loadDailyData();
  }, [profile, db]);

  useEffect(() => {
    if (!fastingState.isActive) return;
    const timer = window.setInterval(() => setNowTick(Date.now()), 15000);
    return () => window.clearInterval(timer);
  }, [fastingState.isActive]);

  const saveFastingState = async (next: FastingState) => {
    setFastingState(next);
    await db.meta.put({ key: 'fasting_state', value: JSON.stringify(next) });
  };

  const toggleFastQuick = async () => {
    if (fastingState.isActive) {
      const evalFast = evaluateFastingStatus(fastingState);
      await saveFastingState({
        ...fastingState,
        isActive: false,
        startedAt: null,
        completedFasts: fastingState.completedFasts + (evalFast.goalCompleted ? 1 : 0),
      });
    } else {
      await saveFastingState({
        ...fastingState,
        isActive: true,
        startedAt: new Date().toISOString(),
      });
      setNowTick(Date.now());
    }
  };

  const changeFastProtocol = async (protocol: FastingProtocolId) => {
    await saveFastingState({ ...fastingState, protocol });
  };

  const addWater = async (amountMl: number) => {
    if (!profile) return;
    setIsAddingWater(true);
    const now = new Date().toISOString();
    await db.waterLogs.put({
      id: crypto.randomUUID(),
      userId: profile.id,
      date: todayStr,
      amountMl,
      at: now,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
      version: 1,
    });
    await loadDailyData();
    setIsAddingWater(false);
  };

  const addSteps = async (amount: number) => {
    if (!profile) return;
    const now = new Date().toISOString();
    const currentSteps = stepLog?.steps ?? 0;
    const newSteps = Math.max(0, currentSteps + amount);
    const km = parseFloat((newSteps * 0.00075).toFixed(2));

    await db.stepLogs.put({
      id: stepLog?.id || crypto.randomUUID(),
      userId: profile.id,
      date: todayStr,
      steps: newSteps,
      distanceKm: km,
      source: 'manual',
      createdAt: stepLog?.createdAt || now,
      updatedAt: now,
      deletedAt: null,
      version: (stepLog?.version || 0) + 1,
    });
    await loadDailyData();
  };

  // --- ECUACIÓN ENERGÉTICA DINÁMICA ESTILO FITIA + ENTRENO TÁCTICO ---
  const totalWaterMl = waterLogs.reduce((acc, curr) => acc + curr.amountMl, 0);
  const targetWater = profile ? waterTargetMl(profile.initialWeightKg, 60) : 2500;
  const waterPct = Math.min(100, Math.round((totalWaterMl / targetWater) * 100));

  const consumedCalories = Math.round(foodLogs.reduce((acc, curr) => acc + curr.nutrients.kcal, 0));
  const consumedProtein = Math.round(foodLogs.reduce((acc, curr) => acc + curr.nutrients.proteinG, 0));
  const consumedCarbs = Math.round(foodLogs.reduce((acc, curr) => acc + curr.nutrients.carbsG, 0));
  const consumedFat = Math.round(foodLogs.reduce((acc, curr) => acc + curr.nutrients.fatG, 0));
  const consumedFiber = Math.round(foodLogs.reduce((acc, curr) => acc + (curr.nutrients.fiberG || 0), 0));

  const stepsCount = stepLog?.steps ?? 0;
  const stepTarget = profile?.avgDailySteps ?? 8000;
  const stepPct = Math.min(100, Math.round((stepsCount / stepTarget) * 100));
  const targetKm = (stepTarget * 0.00075).toFixed(1);

  // Calorías activas quemadas: pasos extra + sesiones de entrenamiento registradas hoy
  const stepsKcalBurned = Math.round(stepsCount * 0.038);
  const workoutsKcalBurned = todaySessions.reduce((acc, sess) => {
    const matchKcal = sess.notes?.match(/(\d+)\s*kcal/i);
    return acc + (matchKcal ? parseInt(matchKcal[1]!, 10) : 320);
  }, 0);
  const totalBurnedActiveKcal = stepsKcalBurned + workoutsKcalBurned;

  const baseTargetCal = goal?.planCalories ?? 2000;
  // Bonificación adaptativa prudente (50% de las kcal activas para preservar déficit real)
  const effectiveTargetCal = baseTargetCal + Math.round(totalBurnedActiveKcal * 0.45);
  const remainingCalories = effectiveTargetCal - consumedCalories;
  const isOverCalories = remainingCalories < 0;

  const targetProtein = goal?.proteinG ?? 150;
  const targetCarbs = goal?.carbsG ?? 180;
  const targetFat = goal?.fatG ?? 55;
  const targetFiber = goal?.fiberG ?? 28;

  const calRingPct = Math.min(100, Math.max(0, Math.round((consumedCalories / Math.max(1, effectiveTargetCal)) * 100)));
  const protPct = Math.min(100, Math.round((consumedProtein / Math.max(1, targetProtein)) * 100));
  const carbPct = Math.min(100, Math.round((consumedCarbs / Math.max(1, targetCarbs)) * 100));
  const fatPct = Math.min(100, Math.round((consumedFat / Math.max(1, targetFat)) * 100));
  const fiberPct = Math.min(100, Math.round((consumedFiber / Math.max(1, targetFiber)) * 100));

  // Puntaje Nutricional Diario (0-100) inspirado en Fitia Score
  const calAdherenceScore =
    consumedCalories === 0
      ? 25
      : Math.max(0, 40 - Math.round((Math.abs(consumedCalories - effectiveTargetCal) / effectiveTargetCal) * 45));
  const protScore = Math.round((protPct / 100) * 30);
  const waterScore = Math.round((waterPct / 100) * 15);
  const fiberAndActivityScore = Math.round(((fiberPct * 0.5 + stepPct * 0.5) / 100) * 15);
  const dailyNutritionScore = Math.min(100, Math.max(10, calAdherenceScore + protScore + waterScore + fiberAndActivityScore));

  // Geometría SVG del Anillo Energético
  const ringRadius = 64;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringStrokeDashoffset = ringCircumference - (calRingPct / 100) * ringCircumference;

  const fastingEval = evaluateFastingStatus(fastingState, nowTick);

  const alerts = generateSmartAlerts({
    consecutiveTrainingDays: 2,
    daysWithoutFoodLog: foodLogs.length === 0 ? 1 : 0,
    calorieFloor: 1550,
    recentLoggedCalories: consumedCalories > 0 ? consumedCalories : undefined,
    consecutiveWeeksStalledWeight: 0,
    waistDecreasingWhileWeightStable: false,
    performanceDroppingWeeks: 0,
    hasNightSweatsNotice: false,
  });

  return (
    <div className="space-y-6 pb-20 md:pb-6 animate-fade-in">
      {/* 1. CABECERA EJECUTIVA + RESUMEN DE OBJETIVO */}
      <div className="bg-gradient-to-r from-emerald-950/80 via-slate-900 to-slate-950 p-6 rounded-2xl border border-emerald-500/25 shadow-xl">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2 mb-1.5">
              <span className="text-[10px] uppercase tracking-widest px-2.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 font-bold">
                PANEL INTELIGENTE • HOY
              </span>
              <span className="text-[10px] uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-cyan-500/15 text-cyan-300 border border-cyan-500/30 font-semibold">
                Puntaje Diario: {dailyNutritionScore}/100
              </span>
              {todaySessions.length > 0 && (
                <span className="text-[10px] uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-amber-500/15 text-amber-300 border border-amber-500/30 font-bold">
                  🔥 {todaySessions.length} Entreno Completado
                </span>
              )}
            </div>
            <h1 className="text-2xl md:text-3xl font-extrabold text-white tracking-tight">
              HOLA, {profile?.firstName?.toUpperCase() ?? 'ATLETA'}
            </h1>
            <p className="text-xs sm:text-sm text-slate-300 mt-1">
              Meta activa: de <strong className="text-white">{profile?.initialWeightKg} kg</strong> a{' '}
              <strong className="text-emerald-400">{goal?.targetWeightKg} kg</strong> • Nutrición estilo Fitia + Sobrecarga Táctica
            </p>
          </div>

          <div className="flex items-center gap-2.5">
            <div className="bg-slate-800/80 border border-slate-700/60 rounded-xl px-4 py-2.5 text-center">
              <div className="text-[10px] text-slate-400 uppercase tracking-wide">Peso Base</div>
              <div className="text-lg font-extrabold text-white">{profile?.initialWeightKg} kg</div>
            </div>
            <div className="bg-emerald-950/60 border border-emerald-500/40 rounded-xl px-4 py-2.5 text-center">
              <div className="text-[10px] text-emerald-300 uppercase tracking-wide">Por Ajustar</div>
              <div className="text-lg font-extrabold text-emerald-400">
                {goal && profile ? Math.abs(profile.initialWeightKg - goal.targetWeightKg).toFixed(1) : '0.0'} kg
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* 2. CENTRO DE CONTROL ENERGÉTICO ESTILO FITIA (ANILLO DINÁMICO + 4 MACROS + ACCIONES RÁPIDAS) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Tarjeta Anillo Calórico + Desglose de Macros (8 columnas) */}
        <div className="lg:col-span-8 bg-slate-900/95 border border-slate-800 rounded-2xl p-6 shadow-xl flex flex-col justify-between space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
            <div>
              <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-400">
                BALANCE ENERGÉTICO EN TIEMPO REAL
              </span>
              <h2 className="text-lg font-bold text-white">Anillo de Calorías y Macronutrientes</h2>
            </div>
            <div className="flex flex-wrap gap-1.5">
              <button
                onClick={() => setActiveTab('nutrition')}
                className="px-3 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold text-xs transition-all shadow-md shadow-emerald-500/20"
              >
                + Registrar Comida / Voz / Foto
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-center">
            {/* Ecuación + Anillo SVG (5 cols) */}
            <div className="md:col-span-5 flex flex-col items-center justify-center">
              <div className="relative w-40 h-40 flex items-center justify-center">
                <svg className="w-40 h-40 -rotate-90" viewBox="0 0 148 148">
                  <circle
                    cx="74"
                    cy="74"
                    r={ringRadius}
                    fill="transparent"
                    stroke="currentColor"
                    strokeWidth="12"
                    className="text-slate-800"
                  />
                  <circle
                    cx="74"
                    cy="74"
                    r={ringRadius}
                    fill="transparent"
                    stroke="currentColor"
                    strokeWidth="12"
                    strokeLinecap="round"
                    strokeDasharray={ringCircumference}
                    strokeDashoffset={ringStrokeDashoffset}
                    className={`transition-all duration-700 ${
                      isOverCalories ? 'text-rose-500' : 'text-emerald-400'
                    }`}
                  />
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-2">
                  <span className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold">
                    {isOverCalories ? 'Exceso' : 'Restantes'}
                  </span>
                  <span
                    className={`text-2xl font-black font-mono leading-none mt-0.5 ${
                      isOverCalories ? 'text-rose-400' : 'text-white'
                    }`}
                  >
                    {Math.abs(remainingCalories)}
                  </span>
                  <span className="text-[10px] text-slate-400 mt-0.5">kcal hoy</span>
                </div>
              </div>

              {/* Ecuación Base + Quemadas - Consumidas */}
              <div className="w-full grid grid-cols-3 gap-1.5 mt-3 text-center">
                <div className="bg-slate-800/60 border border-slate-800 rounded-xl py-1.5 px-1">
                  <span className="text-[9px] text-slate-400 block uppercase">Meta Base</span>
                  <span className="text-xs font-bold text-white font-mono">{baseTargetCal}</span>
                </div>
                <div className="bg-slate-800/60 border border-slate-800 rounded-xl py-1.5 px-1">
                  <span className="text-[9px] text-emerald-400 block uppercase">Consumidas</span>
                  <span className="text-xs font-bold text-emerald-400 font-mono">{consumedCalories}</span>
                </div>
                <div className="bg-slate-800/60 border border-slate-800 rounded-xl py-1.5 px-1">
                  <span className="text-[9px] text-amber-400 block uppercase">Quemadas</span>
                  <span className="text-xs font-bold text-amber-300 font-mono">+{totalBurnedActiveKcal}</span>
                </div>
              </div>
            </div>

            {/* 4 Barras de Macros con Precisión Cuantitativa (7 cols) */}
            <div className="md:col-span-7 space-y-3.5">
              {/* Proteínas */}
              <div>
                <div className="flex justify-between items-center text-xs mb-1">
                  <span className="font-bold text-cyan-300 flex items-center gap-1.5">
                    <span>🥩</span> Proteínas
                  </span>
                  <span className="font-mono text-slate-300">
                    <strong className="text-white">{consumedProtein}g</strong> / {targetProtein}g ({protPct}%)
                  </span>
                </div>
                <div className="w-full bg-slate-800 h-2.5 rounded-full overflow-hidden">
                  <div
                    className="bg-cyan-400 h-full rounded-full transition-all duration-500"
                    style={{ width: `${protPct}%` }}
                  />
                </div>
              </div>

              {/* Carbohidratos */}
              <div>
                <div className="flex justify-between items-center text-xs mb-1">
                  <span className="font-bold text-amber-300 flex items-center gap-1.5">
                    <span>🥔</span> Carbohidratos
                  </span>
                  <span className="font-mono text-slate-300">
                    <strong className="text-white">{consumedCarbs}g</strong> / {targetCarbs}g ({carbPct}%)
                  </span>
                </div>
                <div className="w-full bg-slate-800 h-2.5 rounded-full overflow-hidden">
                  <div
                    className="bg-amber-400 h-full rounded-full transition-all duration-500"
                    style={{ width: `${carbPct}%` }}
                  />
                </div>
              </div>

              {/* Grasas */}
              <div>
                <div className="flex justify-between items-center text-xs mb-1">
                  <span className="font-bold text-rose-300 flex items-center gap-1.5">
                    <span>🥑</span> Grasas Saludables
                  </span>
                  <span className="font-mono text-slate-300">
                    <strong className="text-white">{consumedFat}g</strong> / {targetFat}g ({fatPct}%)
                  </span>
                </div>
                <div className="w-full bg-slate-800 h-2.5 rounded-full overflow-hidden">
                  <div
                    className="bg-rose-400 h-full rounded-full transition-all duration-500"
                    style={{ width: `${fatPct}%` }}
                  />
                </div>
              </div>

              {/* Fibra + Puntaje */}
              <div>
                <div className="flex justify-between items-center text-xs mb-1">
                  <span className="font-bold text-teal-300 flex items-center gap-1.5">
                    <span>🌿</span> Fibra Dietética
                  </span>
                  <span className="font-mono text-slate-300">
                    <strong className="text-white">{consumedFiber}g</strong> / {targetFiber}g ({fiberPct}%)
                  </span>
                </div>
                <div className="w-full bg-slate-800 h-2 rounded-full overflow-hidden">
                  <div
                    className="bg-teal-400 h-full rounded-full transition-all duration-500"
                    style={{ width: `${fiberPct}%` }}
                  />
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Tarjeta Ayuno Intermitente en Vivo (4 columnas) */}
        <div className="lg:col-span-4 bg-slate-900/95 border border-indigo-500/25 rounded-2xl p-5 shadow-xl flex flex-col justify-between space-y-4">
          <div>
            <div className="flex items-center justify-between">
              <span className="text-[10px] uppercase tracking-wider font-bold text-indigo-300">
                ⏳ AYUNO INTERMITENTE
              </span>
              <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-indigo-500/15 text-indigo-300 border border-indigo-500/30">
                Rachas: {fastingState.completedFasts}
              </span>
            </div>

            <div className="flex flex-wrap gap-1 mt-2.5">
              {FASTING_PROTOCOLS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => changeFastProtocol(p.id)}
                  className={`text-[10px] px-2 py-1 rounded-lg font-bold transition-all ${
                    fastingState.protocol === p.id
                      ? 'bg-indigo-500 text-white shadow'
                      : 'bg-slate-800 text-slate-400 hover:text-white'
                  }`}
                >
                  {p.id}
                </button>
              ))}
            </div>
          </div>

          <div className="bg-slate-800/60 border border-slate-800 rounded-xl p-3.5 space-y-2">
            <div className="flex justify-between items-center">
              <span className="text-xs font-bold text-white">
                {fastingEval.isActive ? fastingEval.currentStage.name : 'En Ventana de Alimentación'}
              </span>
              <span className="text-xs font-mono font-extrabold text-indigo-300">
                {fastingEval.progressPct}%
              </span>
            </div>
            <div className="w-full bg-slate-900 h-2 rounded-full overflow-hidden">
              <div
                className="bg-gradient-to-r from-indigo-500 to-cyan-400 h-full rounded-full transition-all duration-500"
                style={{ width: `${fastingEval.progressPct}%` }}
              />
            </div>
            <div className="flex justify-between text-[11px] text-slate-300 font-mono">
              <span>Transcurrido: {fastingEval.elapsedFormatted}</span>
              {fastingEval.endsAtFormatted && <span>Fin: {fastingEval.endsAtFormatted}</span>}
            </div>
            <p className="text-[11px] text-slate-400 leading-snug">
              {fastingEval.isActive
                ? fastingEval.currentStage.summary
                : fastingEval.protocolSpec.description}
            </p>
          </div>

          <div className="flex gap-2">
            <button
              type="button"
              onClick={toggleFastQuick}
              className={`flex-1 py-2.5 rounded-xl text-xs font-extrabold transition-all ${
                fastingEval.isActive
                  ? 'bg-rose-500/20 hover:bg-rose-500/30 text-rose-300 border border-rose-500/40'
                  : 'bg-indigo-500 hover:bg-indigo-400 text-white shadow-lg shadow-indigo-500/20'
              }`}
            >
              {fastingEval.isActive ? '⏹ Finalizar Ayuno' : `▶ Iniciar Ayuno ${fastingState.protocol}`}
            </button>
          </div>
        </div>
      </div>

      {/* 3. ALERTAS FISIOLÓGICAS INTELIGENTES */}
      {alerts.length > 0 && (
        <div className="space-y-2">
          {alerts.map((al) => (
            <div
              key={al.id}
              className={`p-4 rounded-xl border flex items-start gap-3 text-sm ${
                al.type === 'warning'
                  ? 'bg-amber-950/30 border-amber-500/40 text-amber-200'
                  : al.type === 'celebration'
                  ? 'bg-emerald-950/30 border-emerald-500/40 text-emerald-200'
                  : 'bg-cyan-950/30 border-cyan-500/40 text-cyan-200'
              }`}
            >
              <span className="text-lg">
                {al.type === 'warning' ? '⚠️' : al.type === 'celebration' ? '🎉' : '💡'}
              </span>
              <div className="flex-1">
                <div className="font-semibold text-white">{al.title}</div>
                <div className="text-xs opacity-90 mt-0.5">{al.message}</div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* 4. TELEMETRÍA DIARIA: HIDRATACIÓN + CAMINATA DUAL (PASOS & KM) + ENTRENAMIENTO */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Hidratación */}
        <div className="bg-slate-900/90 border border-blue-500/20 p-5 rounded-2xl shadow-lg flex flex-col justify-between space-y-3">
          <div className="flex justify-between items-start">
            <div>
              <span className="text-[10px] text-blue-400 uppercase font-bold tracking-wider">
                💧 HIDRATACIÓN CELULAR
              </span>
              <div className="text-2xl font-extrabold text-white mt-0.5">
                {(totalWaterMl / 1000).toFixed(2)} L{' '}
                <span className="text-xs font-normal text-slate-400">
                  / {(targetWater / 1000).toFixed(1)} L ({Math.round(totalWaterMl / 250)} vasos)
                </span>
              </div>
            </div>
            <span className="text-sm font-mono font-bold text-blue-300 bg-blue-500/15 px-2.5 py-1 rounded-lg border border-blue-500/30">
              {waterPct}%
            </span>
          </div>
          <div className="w-full bg-slate-800 h-2.5 rounded-full overflow-hidden">
            <div
              className="bg-blue-500 h-full rounded-full transition-all duration-500"
              style={{ width: `${waterPct}%` }}
            />
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => addWater(250)}
              disabled={isAddingWater}
              className="flex-1 py-2 px-3 text-xs font-bold bg-blue-600/25 hover:bg-blue-600/40 text-blue-300 rounded-xl border border-blue-500/30 transition-colors"
            >
              + 1 Vaso (250 ml)
            </button>
            <button
              onClick={() => addWater(500)}
              disabled={isAddingWater}
              className="flex-1 py-2 px-3 text-xs font-bold bg-blue-600/25 hover:bg-blue-600/40 text-blue-300 rounded-xl border border-blue-500/30 transition-colors"
            >
              + Botella (500 ml)
            </button>
          </div>
        </div>

        {/* Caminata Dual: Pasos y Kilómetros */}
        <div className="bg-slate-900/90 border border-purple-500/20 p-5 rounded-2xl shadow-lg flex flex-col justify-between space-y-3">
          <div className="flex justify-between items-start">
            <div>
              <span className="text-[10px] text-purple-400 uppercase font-bold tracking-wider">
                🚶 CAMINATA DIARIA (PASOS + KM)
              </span>
              <div className="flex items-baseline gap-2.5 mt-0.5">
                <span className="text-2xl font-extrabold text-white">
                  {stepsCount.toLocaleString()} <span className="text-xs font-normal text-slate-400">pasos</span>
                </span>
                <span className="text-sm font-extrabold text-purple-300 font-mono">
                  • {(stepsCount * 0.00075).toFixed(2)} / {targetKm} km
                </span>
              </div>
            </div>
            <span className="text-xs font-mono font-bold text-amber-300 bg-amber-500/15 px-2.5 py-1 rounded-lg border border-amber-500/30">
              +{stepsKcalBurned} kcal
            </span>
          </div>
          <div className="w-full bg-slate-800 h-2.5 rounded-full overflow-hidden">
            <div
              className="bg-purple-500 h-full rounded-full transition-all duration-500"
              style={{ width: `${stepPct}%` }}
            />
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => addSteps(1000)}
              className="flex-1 py-2 px-3 text-xs font-bold bg-purple-600/25 hover:bg-purple-600/40 text-purple-300 rounded-xl border border-purple-500/30 transition-colors"
            >
              +1,000 pasos (~0.75 km)
            </button>
            <button
              onClick={() => addSteps(3000)}
              className="flex-1 py-2 px-3 text-xs font-bold bg-purple-600/25 hover:bg-purple-600/40 text-purple-300 rounded-xl border border-purple-500/30 transition-colors"
            >
              +3,000 pasos (~2.25 km)
            </button>
          </div>
        </div>
      </div>

      {/* 5. BLOQUE DE ENTRENAMIENTO SINCRONIZADO CON GASTO ENERGÉTICO */}
      <div className="bg-slate-900/90 border border-slate-800 p-6 rounded-2xl shadow-xl">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-4 pb-4 border-b border-slate-800">
          <div>
            <div className="text-xs uppercase font-bold text-emerald-400">
              PROTOCOLO DE FUERZA & CALISTENIA MILITAR
            </div>
            <h3 className="text-xl font-bold text-white mt-0.5">
              {todaySessions.length > 0
                ? `✅ Sesión Registrada Hoy (+${workoutsKcalBurned} kcal acreditadas al Anillo)`
                : 'Sesión Programada: Fuerza Adaptativa & Desafío 21 Días'}
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Series dinámicas (+ / -), guía biomecánica y sincronización directa con tus macros de hoy.
            </p>
          </div>
          <button
            onClick={() => setActiveTab('training')}
            className="px-5 py-2.5 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold text-xs sm:text-sm rounded-xl transition-transform active:scale-95 shadow-lg shadow-emerald-500/20"
          >
            🏋️ Abrir Sala de Entreno
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
          <button
            onClick={() => setIsMayaOpen(true)}
            className="py-3 px-3 bg-gradient-to-r from-emerald-950 to-teal-950 border border-emerald-500/40 hover:border-emerald-400 text-emerald-300 font-bold text-xs rounded-xl flex items-center justify-center gap-2 transition-all"
          >
            <span>🤖</span> Coach Maya IA
          </button>
          <button
            onClick={() => setActiveTab('nutrition')}
            className="py-3 px-3 bg-slate-800/70 border border-slate-700 hover:border-emerald-500/40 text-white font-semibold text-xs rounded-xl flex items-center justify-center gap-2 transition-colors"
          >
            <span>🎙️</span> Dictar Comida IA
          </button>
          <button
            onClick={() => setActiveTab('nutrition')}
            className="py-3 px-3 bg-slate-800/70 border border-slate-700 hover:border-emerald-500/40 text-white font-semibold text-xs rounded-xl flex items-center justify-center gap-2 transition-colors"
          >
            <span>🛒</span> Lista de Compras
          </button>
          <button
            onClick={() => setActiveTab('timer')}
            className="py-3 px-3 bg-slate-800/70 border border-slate-700 hover:border-emerald-500/40 text-white font-semibold text-xs rounded-xl flex items-center justify-center gap-2 transition-colors"
          >
            <span>⏱️</span> Timer Táctico HIIT
          </button>
          <button
            onClick={() => setActiveTab('progress')}
            className="py-3 px-3 bg-gradient-to-r from-cyan-950 to-slate-900 border border-cyan-500/40 hover:border-cyan-400 text-cyan-300 font-bold text-xs rounded-xl flex items-center justify-center gap-2 transition-colors"
          >
            <span>📊</span> Avance Semanal
          </button>
        </div>
      </div>
    </div>
  );
};
